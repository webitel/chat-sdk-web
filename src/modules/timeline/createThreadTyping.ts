import type {
	ChatsSocketUnsubscribe,
	IChatsSocketClient,
} from '../socket/classes/ChatsSocketClient';
import { ChatsSocketMessage } from '../socket/enums/ChatsSocketMessage.enum';
import type {
	ISocketMessage,
	SocketTypingEventPayload,
} from '../socket/types/ChatsSocketClientEventsPayload.types';
import type { SocketPeerModel } from '../socket/types/models/SocketPeerModel.types';
import type { IThread } from '../threads/types/Thread.types';

/** Someone typing in the thread right now. */
export interface ThreadTypingMember {
	readonly member: SocketPeerModel;
	/** the live draft, where the preview feature is on */
	readonly previewText?: string;
}

export interface ThreadTypingSnapshot {
	/** in the order they started typing */
	readonly typing: readonly ThreadTypingMember[];
}

export interface ThreadTypingOptions {
	thread: Pick<IThread, 'id' | 'sendTyping'>;
	socket: Pick<IChatsSocketClient, 'onMessage'>;
	/** how long others show the caller's indicator; default 6000 ms (server max 30000) */
	timeoutMs?: number;
	/** `notifyTyping` sends at most once per this window; default 4000 ms */
	resendMs?: number;
}

export interface IThreadTyping {
	getSnapshot: () => ThreadTypingSnapshot;
	subscribe: (listener: () => void) => () => void;
	/**
	 * Call it on every keystroke: it sends "…is typing" at most once per
	 * `resendMs`, so the indicator stays up while the user types.
	 */
	notifyTyping: (previewText?: string) => void;
	/** The caller sent their message: the next keystroke may notify at once. */
	stopTyping: () => void;
	dispose: () => void;
}

const DEFAULT_TIMEOUT_MS = 6000;
const DEFAULT_RESEND_MS = 4000;

/**
 * Who is typing in one thread, with expiry, and a throttled way to say the
 * caller is (ADR 6). Same contract as the timeline: `getSnapshot` /
 * `subscribe` / `dispose`.
 */
export function createThreadTyping({
	thread,
	socket,
	timeoutMs = DEFAULT_TIMEOUT_MS,
	resendMs = DEFAULT_RESEND_MS,
}: ThreadTypingOptions): IThreadTyping {
	const listeners = new Set<() => void>();
	const timers = new Map<string, ReturnType<typeof setTimeout>>();
	let snapshot: ThreadTypingSnapshot = {
		typing: [],
	};
	/** when typing was last sent; `undefined`: not sent since the last stop */
	let lastSentAt: number | undefined;
	let disposed = false;

	const setTyping = (typing: readonly ThreadTypingMember[]) => {
		if (disposed) return;
		snapshot = {
			typing,
		};
		for (const listener of listeners) listener();
	};

	const stop = (memberId: string) => {
		clearTimeout(timers.get(memberId));
		timers.delete(memberId);
		if (snapshot.typing.some(({ member }) => member.id === memberId)) {
			setTyping(snapshot.typing.filter(({ member }) => member.id !== memberId));
		}
	};

	const onTyping = (payload: SocketTypingEventPayload) => {
		if (payload.threadId !== thread.id || !payload.from) return;
		const { from, previewText } = payload;
		const entry: ThreadTypingMember = {
			member: from,
			...(previewText !== undefined && {
				previewText,
			}),
		};
		const index = snapshot.typing.findIndex(
			({ member }) => member.id === from.id,
		);
		setTyping(
			index === -1
				? [
						...snapshot.typing,
						entry,
					]
				: snapshot.typing.map((typing, i) => (i === index ? entry : typing)),
		);
		clearTimeout(timers.get(from.id));
		timers.set(
			from.id,
			setTimeout(() => stop(from.id), payload.timeoutMs),
		);
	};

	const unsubscribes: ChatsSocketUnsubscribe[] = [
		socket.onMessage(ChatsSocketMessage.Typing, (payload) => {
			onTyping(payload as SocketTypingEventPayload);
		}),
		// a member's message ends their typing
		socket.onMessage(ChatsSocketMessage.ThreadMessage, (payload) => {
			const message = payload as ISocketMessage;
			if (message.threadId === thread.id && message.sender) {
				stop(message.sender.id);
			}
		}),
	];

	return {
		getSnapshot: () => snapshot,
		subscribe: (listener) => {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		notifyTyping: (previewText) => {
			const now = Date.now();
			if (disposed) return;
			if (lastSentAt !== undefined && now - lastSentAt < resendMs) return;
			lastSentAt = now;
			void thread
				.sendTyping({
					timeoutMs,
					...(previewText !== undefined && {
						previewText,
					}),
				})
				.catch(() => {
					// an indicator is best-effort; let the next keystroke try again
					lastSentAt = undefined;
				});
		},
		stopTyping: () => {
			lastSentAt = undefined;
		},
		dispose: () => {
			if (disposed) return;
			disposed = true;
			for (const unsubscribe of unsubscribes) unsubscribe();
			for (const timer of timers.values()) clearTimeout(timer);
			timers.clear();
			listeners.clear();
		},
	};
}
