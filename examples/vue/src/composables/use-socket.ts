import type {
	ISocketMessage,
	ISocketThread,
	IThreadPreviews,
	ITypingTracker,
	SocketMemberAddedEventPayload,
	SocketMemberLeftEventPayload,
	SocketMessageDeletedEventPayload,
	SocketMessageEditedEventPayload,
	SocketMessageReactionEventPayload,
	SocketResyncEventPayload,
	SocketTypingEventPayload,
	SocketVariablesEventPayload,
} from '@webitel/chat-web-sdk';
import {
	type ChatsSocketConnection,
	ChatsSocketConnectionStatus,
	ChatsSocketMessage,
	createAccountService,
	createChatsSocketClient,
	createThreadPreviews,
	createThreadsService,
	createTypingTracker,
	type ThreadPreviewsSnapshot,
	type TypingTrackerSnapshot,
} from '@webitel/chat-web-sdk';
import { shallowRef } from 'vue';
import { makeServiceConfig, makeSocketConfig } from '../configs';

type SocketClient = ReturnType<typeof createChatsSocketClient>;

const client = shallowRef<SocketClient | null>(null);
/** the status with signing in / reconnecting / next retry, for the header and the connect form */
const connection = shallowRef<ChatsSocketConnection>({
	status: ChatsSocketConnectionStatus.Idle,
	authenticated: false,
	reconnecting: false,
	attempt: 0,
});
const currentServiceConfig = shallowRef(makeServiceConfig('', ''));
/** who is typing in every thread, one per socket: the thread list and the open thread read it */
const typingTracker = shallowRef<ITypingTracker | null>(null);
const typingByThread = shallowRef<TypingTrackerSnapshot['byThread']>({});

function startTypingTracker(socket: SocketClient) {
	stopTypingTracker();
	const tracker = createTypingTracker({
		socket,
	});
	tracker.subscribe(() => {
		typingByThread.value = tracker.getSnapshot().byThread;
	});
	typingTracker.value = tracker;
}

function stopTypingTracker() {
	typingTracker.value?.dispose();
	typingTracker.value = null;
	typingByThread.value = {};
}

/** each thread's newest message, unread count and the tab counters: the thread list reads it */
const threadPreviews = shallowRef<IThreadPreviews | null>(null);
const previewsSnapshot = shallowRef<ThreadPreviewsSnapshot>({
	byThread: {},
	order: [],
});

async function startThreadPreviews(
	socket: SocketClient,
	serviceConfig: ReturnType<typeof makeServiceConfig>,
) {
	stopThreadPreviews();
	// who the caller is, so their own messages are not counted unread
	let self: Awaited<
		ReturnType<ReturnType<typeof createAccountService>['getAccount']>
	>['contact'];
	try {
		self = (await createAccountService(serviceConfig).getAccount()).contact;
	} catch {
		// without it, the caller's messages from other devices count as unread
	}
	if (client.value !== socket) return; // reconnected or logged out meanwhile
	const previews = createThreadPreviews({
		socket,
		self,
		threadsService: createThreadsService(serviceConfig),
		counters: true,
	});
	previews.subscribe(() => {
		previewsSnapshot.value = previews.getSnapshot();
	});
	threadPreviews.value = previews;
	previewsSnapshot.value = previews.getSnapshot();
}

function stopThreadPreviews() {
	threadPreviews.value?.dispose();
	threadPreviews.value = null;
	previewsSnapshot.value = {
		byThread: {},
		order: [],
	};
}

/** Payload per socket event, as the SDK emits it (its `onMessage` hands out `unknown`). */
export type SocketEventPayloads = {
	[ChatsSocketMessage.ThreadMessage]: ISocketMessage;
	[ChatsSocketMessage.ThreadCreated]: ISocketThread;
	[ChatsSocketMessage.MemberAdded]: SocketMemberAddedEventPayload;
	[ChatsSocketMessage.MemberLeft]: SocketMemberLeftEventPayload;
	[ChatsSocketMessage.Resync]: SocketResyncEventPayload;
	[ChatsSocketMessage.MessageEdited]: SocketMessageEditedEventPayload;
	[ChatsSocketMessage.MessageDeleted]: SocketMessageDeletedEventPayload;
	[ChatsSocketMessage.MessageReaction]: SocketMessageReactionEventPayload;
	[ChatsSocketMessage.Typing]: SocketTypingEventPayload;
	[ChatsSocketMessage.VariableSet]: SocketVariablesEventPayload;
	[ChatsSocketMessage.VariableFlush]: SocketVariablesEventPayload;
};

type SocketEventName = keyof SocketEventPayloads;

const socketEventNames: Record<SocketEventName, true> = {
	[ChatsSocketMessage.ThreadMessage]: true,
	[ChatsSocketMessage.ThreadCreated]: true,
	[ChatsSocketMessage.MemberAdded]: true,
	[ChatsSocketMessage.MemberLeft]: true,
	[ChatsSocketMessage.Resync]: true,
	[ChatsSocketMessage.MessageEdited]: true,
	[ChatsSocketMessage.MessageDeleted]: true,
	[ChatsSocketMessage.MessageReaction]: true,
	[ChatsSocketMessage.Typing]: true,
	[ChatsSocketMessage.VariableSet]: true,
	[ChatsSocketMessage.VariableFlush]: true,
};

// survive reconnecting with another client: handlers live here, not on the client
const handlers = new Map<SocketEventName, Set<(data: never) => void>>();

export function useSocket() {
	function attachHandlers(c: SocketClient) {
		connection.value = c.getConnection();
		c.onConnectionChange((next) => {
			connection.value = next;
		});

		for (const event of Object.keys(socketEventNames) as SocketEventName[]) {
			c.onMessage(event, (data) => {
				handlers.get(event)?.forEach((h) => {
					h(data as never);
				});
			});
		}
	}

	async function connect(
		wsUrl: string,
		httpUrl: string,
		token: string,
	): Promise<void> {
		try {
			await client.value?.disconnect();
		} catch {}

		const sc = makeServiceConfig(httpUrl, token);
		const wc = makeSocketConfig(wsUrl, token);
		currentServiceConfig.value = sc;

		const c = createChatsSocketClient({
			socketConfig: wc,
			serviceConfig: sc,
			// demo: react to DevTools / OS offline right away (TCP alone often lags)
			followBrowserNetwork: true,
		});
		attachHandlers(c);
		client.value = c;
		startTypingTracker(c);
		void startThreadPreviews(c, sc);

		try {
			await c.connect();
		} catch (err) {
			// the form shows the error and the user retries: stop the background retries
			await c.disconnect();
			client.value = null;
			stopTypingTracker();
			stopThreadPreviews();
			throw err;
		}
	}

	async function disconnect(): Promise<void> {
		try {
			await client.value?.disconnect();
		} catch {}
		client.value = null;
		stopTypingTracker();
		stopThreadPreviews();
	}

	function onSocketEvent<Event extends SocketEventName>(
		event: Event,
		cb: (payload: SocketEventPayloads[Event]) => void,
	): () => void {
		const set = handlers.get(event) ?? new Set();
		handlers.set(event, set);
		set.add(cb);
		return () => set.delete(cb);
	}

	const onThreadMessage = (cb: (msg: ISocketMessage) => void) =>
		onSocketEvent(ChatsSocketMessage.ThreadMessage, cb);

	const onThreadCreated = (cb: (thread: ISocketThread) => void) =>
		onSocketEvent(ChatsSocketMessage.ThreadCreated, cb);

	const onMemberAdded = (
		cb: (payload: SocketMemberAddedEventPayload) => void,
	) => onSocketEvent(ChatsSocketMessage.MemberAdded, cb);

	const onMemberLeft = (cb: (payload: SocketMemberLeftEventPayload) => void) =>
		onSocketEvent(ChatsSocketMessage.MemberLeft, cb);

	return {
		/** the connected client, for SDK stores that follow it (timeline, typing) */
		client,
		typingTracker,
		typingByThread,
		connection,
		threadPreviews,
		previewsSnapshot,
		serviceConfig: currentServiceConfig,
		connect,
		disconnect,
		onThreadMessage,
		onThreadCreated,
		onMemberAdded,
		onMemberLeft,
		onSocketEvent,
	};
}
