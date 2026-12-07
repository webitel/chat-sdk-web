import {
	type AccountModel,
	type ChatMessage,
	ChatSystemMessageType,
	createAccountService,
	createMessagesService,
	createThreadsService,
	createThreadTimeline,
	createThreadTyping,
	getMessageAuthor,
	getMessageDelivery,
	type IContact,
	type IThread,
	type IThreadTimeline,
	type IThreadTyping,
	type MessageSendContactParams,
	type MessageSendLocationParams,
	type ThreadTimelineSnapshot,
	type ThreadTypingSnapshot,
	toMemberChange,
} from '@webitel/chat-web-sdk';
import { computed, ref, shallowRef } from 'vue';

import { useSocket } from './use-socket';

export type { ChatMessage };

export type ChatSendParams = Parameters<IThread['sendMessage']>[0];

export type ChatTarget =
	| {
			kind: 'thread';
			item: IThread;
	  }
	| {
			kind: 'contact';
			item: IContact;
	  };

const activeChat = shallowRef<ChatTarget | null>(null);
/** the open thread's timeline and typing, as the SDK keeps them */
const timelineSnapshot = shallowRef<ThreadTimelineSnapshot | null>(null);
const typingSnapshot = shallowRef<ThreadTypingSnapshot>({
	typing: [],
});
const sendError = ref<string | null>(null);
/** the last message action that failed (edit, delete, react, button) */
const actionError = ref<string | null>(null);
/** the message the next send answers */
const replyingTo = shallowRef<ChatMessage | null>(null);

let timeline: IThreadTimeline | null = null;
/** who the caller is, for the timeline to tell their messages apart; fetched once */
let selfContact: AccountModel['contact'] | undefined;
let typing: IThreadTyping | null = null;

const errorMessage = (err: unknown) =>
	err instanceof Error ? err.message : String(err);

/** stops following the open thread */
function closeStores() {
	timeline?.dispose();
	typing?.dispose();
	timeline = null;
	typing = null;
	timelineSnapshot.value = null;
	typingSnapshot.value = {
		typing: [],
	};
	sendError.value = null;
	actionError.value = null;
	replyingTo.value = null;
}

export function useActiveChat() {
	const { serviceConfig, client, typingTracker, threadPreviews } = useSocket();

	/** the SDK keeps the thread current; this only mirrors its snapshots into Vue */
	function openThread(thread: IThread) {
		closeStores();
		const socket = client.value;
		if (!socket) return;
		const nextTimeline = createThreadTimeline({
			thread,
			socket,
			self: selfContact,
			// reading here clears the thread's unread count in the list at once
			previews: threadPreviews.value ?? undefined,
		});
		// reads the app's tracker, which the thread list shows too
		const tracker = typingTracker.value;
		const nextTyping = tracker
			? createThreadTyping({
					thread,
					tracker,
				})
			: createThreadTyping({
					thread,
					socket,
				});
		nextTimeline.subscribe(() => {
			timelineSnapshot.value = nextTimeline.getSnapshot();
			// the user is looking at this thread: it is read (sent once per newest message)
			nextTimeline.markRead().catch(() => {
				// a read receipt is not worth an error banner
			});
		});
		nextTyping.subscribe(() => {
			typingSnapshot.value = nextTyping.getSnapshot();
		});
		timeline = nextTimeline;
		typing = nextTyping;
		timelineSnapshot.value = nextTimeline.getSnapshot();
		void nextTimeline.load();
	}

	async function selectThread(thread: IThread) {
		activeChat.value = {
			kind: 'thread',
			item: thread,
		};
		closeStores();
		if (!selfContact) {
			try {
				selfContact = (
					await createAccountService(serviceConfig.value).getAccount()
				).contact;
			} catch {
				// without it, delivery ticks just do not show
			}
		}
		let full = thread;
		try {
			full = await createThreadsService(serviceConfig.value).fetchThread(
				thread.id,
			);
		} catch {
			// the list's copy is enough to follow the thread
		}
		// the user may have opened another chat meanwhile
		const chat = activeChat.value;
		if (chat?.kind !== 'thread' || chat.item.id !== thread.id) return;
		activeChat.value = {
			kind: 'thread',
			item: full,
		};
		openThread(full);
	}

	function selectContact(contact: IContact) {
		closeStores();
		activeChat.value = {
			kind: 'contact',
			item: contact,
		};
	}

	function closeActiveChat() {
		closeStores();
		activeChat.value = null;
	}

	function clearActiveThread(threadId: string) {
		const chat = activeChat.value;
		if (chat?.kind === 'thread' && chat.item.id === threadId) closeActiveChat();
	}

	const messages = computed<readonly ChatMessage[]>(
		() => timelineSnapshot.value?.messages ?? [],
	);
	const messagesLoading = computed(
		() => timelineSnapshot.value?.loading ?? false,
	);
	const messagesError = computed(() => timelineSnapshot.value?.error ?? null);
	const hasOlder = computed(() => timelineSnapshot.value?.hasOlder ?? false);
	const typingNames = computed(() =>
		typingSnapshot.value.typing.map(
			({ member }) =>
				member.contact?.name || member.contact?.username || 'Someone',
		),
	);

	async function runAction(action: () => Promise<unknown>) {
		actionError.value = null;
		try {
			await action();
		} catch (err) {
			actionError.value = errorMessage(err);
		}
	}

	const editMessage = (msg: ChatMessage, body: string) =>
		runAction(async () => timeline?.edit(msg.id, body));

	const deleteMessage = (msg: ChatMessage) =>
		runAction(async () => timeline?.delete(msg.id));

	/** a second click on my own emoji clears it */
	function toggleReaction(msg: ChatMessage, emoji: string) {
		const mine = msg.reactions?.find((reaction) => reaction.reactedByMe);
		return runAction(async () =>
			timeline?.react(msg.id, mine?.emoji === emoji ? '' : emoji),
		);
	}

	/** the open thread shows the pressed button from the response */
	const pressButton = (
		msg: ChatMessage,
		buttonCode: string,
		callbackData?: string,
	) =>
		runAction(async () => {
			const params = {
				buttonCode,
				callbackData,
			};
			if (timeline) await timeline.answerInteractive(msg.id, params);
			else
				await createMessagesService(
					serviceConfig.value,
				).sendInteractiveCallback(msg.id, params);
		});

	const discardMessage = (msg: ChatMessage) => timeline?.discardUnsent(msg.id);

	/** mine? sent / delivered / read, from the open thread's read states */
	const deliveryOf = (msg: ChatMessage) =>
		getMessageDelivery(
			timelineSnapshot.value ?? {
				readStates: {},
			},
			msg,
		);

	/** system / self / bot / member: the bubble's row, name and badge */
	const authorOf = (msg: ChatMessage) =>
		getMessageAuthor(
			{
				selfMemberId: timelineSnapshot.value?.selfMemberId,
				self: selfContact,
			},
			msg,
		);

	/** never sent: as it was; not delivered: with retryOf, replaced by the server */
	const retryMessage = (msg: ChatMessage) =>
		runAction(async () => timeline?.retry(msg.id));

	const startReply = (msg: ChatMessage) => {
		replyingTo.value = msg;
	};
	const cancelReply = () => {
		replyingTo.value = null;
	};

	/** "Ann joined" for a membership system message; its body otherwise */
	const systemLabel = (msg: ChatMessage) => {
		const chat = activeChat.value;
		// named from the open thread's members; one who just joined once the thread is refetched
		const change = toMemberChange(msg, {
			members: chat?.kind === 'thread' ? chat.item.members : [],
		});
		const name = (member: { name?: string }) => member.name ?? 'Someone';
		switch (change?.type) {
			case ChatSystemMessageType.MemberAdded:
				return `${name(change.member)} joined`;
			case ChatSystemMessageType.MemberRemoved:
				return `${name(change.member)} left`;
			case ChatSystemMessageType.Transferred:
				return `${name(change.from)} handed the chat to ${name(change.member)}`;
			default:
				return msg.body || msg.system?.type || 'System message';
		}
	};

	const loadOlder = () => timeline?.loadOlder();

	/** on every keystroke; the SDK throttles what it sends */
	const notifyTyping = () => typing?.notifyTyping();

	async function sendMessage(params: ChatSendParams) {
		const chat = activeChat.value;
		if (!chat) return;
		sendError.value = null;
		const reply = replyingTo.value;
		replyingTo.value = null;
		try {
			if (chat.kind === 'thread') {
				// the message ends the indicator; the next keystroke may send it again
				typing?.stopTyping();
				// shown at once as `sending`, quoting the reply's message; the
				// timeline swaps in the server's copy
				await timeline?.send({
					...params,
					...(reply && {
						replyToMessageId: reply.id,
					}),
				});
			} else {
				await chat.item.sendMessage(params);
			}
		} catch (err) {
			sendError.value = errorMessage(err);
		}
	}

	/** a location or a contact card: on the open thread's timeline, or to the contact */
	async function sendKind(
		send:
			| {
					kind: 'location';
					params: MessageSendLocationParams;
			  }
			| {
					kind: 'contact';
					params: MessageSendContactParams;
			  },
	) {
		const chat = activeChat.value;
		if (!chat) return;
		sendError.value = null;
		try {
			if (send.kind === 'location') {
				await (chat.kind === 'thread'
					? timeline?.sendLocation(send.params)
					: chat.item.sendLocation(send.params));
			} else {
				await (chat.kind === 'thread'
					? timeline?.sendContact(send.params)
					: chat.item.sendContact(send.params));
			}
		} catch (err) {
			sendError.value = errorMessage(err);
		}
	}

	return {
		activeChat,
		messages,
		messagesLoading,
		messagesError,
		hasOlder,
		sendError,
		actionError,
		typing: typingNames,
		selectThread,
		selectContact,
		closeActiveChat,
		clearActiveThread,
		loadOlder,
		sendMessage,
		notifyTyping,
		editMessage,
		deleteMessage,
		toggleReaction,
		pressButton,
		discardMessage,
		retryMessage,
		replyingTo,
		startReply,
		cancelReply,
		sendKind,
		systemLabel,
		deliveryOf,
		authorOf,
	};
}
