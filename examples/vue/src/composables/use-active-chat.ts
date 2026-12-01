import {
	createThreadsService,
	createUpdatesService,
	type IContact,
	type IMessage,
	type ISocketMessage,
	type IThread,
	type SocketMessageDeletedEventPayload,
	type SocketMessageEditedEventPayload,
	type SocketMessageReactionAggregate,
	type SocketMessageReactionEventPayload,
	type SocketTypingEventPayload,
	type UpdatesThreadChanges,
} from '@webitel/chat-web-sdk';
import { ref, shallowRef } from 'vue';

import { useSocket } from './use-socket';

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
/** history (REST shape) and live messages (socket shape) in one list */
export type ChatMessage = IMessage | ISocketMessage;

const messages = ref<ChatMessage[]>([]);
const messagesLoading = ref(false);
const messagesError = ref<string | null>(null);
const sendError = ref<string | null>(null);
const isSending = ref(false);
/** live reaction bars by message id; history does not carry them */
const reactions = ref<Record<string, SocketMessageReactionAggregate[]>>({});
/** who is typing in the active thread, by member id */
const typing = ref<Record<string, string>>({});
let historyRequest = 0;
const typingTimers = new Map<string, ReturnType<typeof setTimeout>>();
/** edit `version` applied per message id */
const editVersions = new Map<string, number>();
/** the last message action that failed (edit, delete, react, button) */
const actionError = ref<string | null>(null);
/** the caller's `fetchUpdates` cursor: from `Connected`, messages and catch-ups */
let updatesCursor: string | undefined;
/** typing is re-sent at most this often; the indicator lasts TYPING_TIMEOUT_MS */
const TYPING_TIMEOUT_MS = 6000;
const TYPING_RESEND_MS = 4000;
let lastTypingSentAt = 0;

export function trackUpdatesCursor(cursor: string | undefined) {
	if (cursor) updatesCursor = cursor;
}

/**
 * `Connected` carries the server's cursor *now*. After a drop it arrives
 * before `onReconnected`, so taking it would skip what was missed: it only
 * starts the cursor when there is none yet.
 */
export function startUpdatesCursor(cursor: string | undefined) {
	if (!updatesCursor) trackUpdatesCursor(cursor);
}

/** A cursor belongs to one user on one server: drop it on disconnect. */
export function resetUpdatesCursor() {
	updatesCursor = undefined;
}

function resetLiveState() {
	historyRequest++;
	actionError.value = null;
	lastTypingSentAt = 0;
	messagesLoading.value = false;
	reactions.value = {};
	typing.value = {};
	typingTimers.forEach(clearTimeout);
	typingTimers.clear();
	editVersions.clear();
}

/** the event belongs to the open thread */
function isActiveThread(threadId: string) {
	const chat = activeChat.value;
	return chat?.kind === 'thread' && chat.item.id === threadId;
}

function stopTyping(memberId: string | undefined) {
	if (!memberId || !(memberId in typing.value)) return;
	clearTimeout(typingTimers.get(memberId));
	typingTimers.delete(memberId);
	const { [memberId]: _, ...rest } = typing.value;
	typing.value = rest;
}

export function useActiveChat() {
	const { serviceConfig } = useSocket();

	async function selectThread(thread: IThread) {
		activeChat.value = {
			kind: 'thread',
			item: thread,
		};
		messages.value = [];
		messagesError.value = null;
		sendError.value = null;
		resetLiveState();

		try {
			const { fetchThread } = createThreadsService(serviceConfig.value);
			const full = await fetchThread(thread.id);
			activeChat.value = {
				kind: 'thread',
				item: full,
			};
			await loadHistory(full);
		} catch {
			await loadHistory(thread);
		}
	}

	function selectContact(contact: IContact) {
		activeChat.value = {
			kind: 'contact',
			item: contact,
		};
		messages.value = [];
		messagesError.value = null;
		sendError.value = null;
		resetLiveState();
	}

	async function loadHistory(thread: IThread) {
		messagesLoading.value = true;
		// a newer load or another chat makes this one stale
		const request = ++historyRequest;
		try {
			const result = await thread.fetchMessageHistory({});
			if (request !== historyRequest) return;
			messages.value = result.items ?? [];
			void markActiveRead();
		} catch (err) {
			if (request !== historyRequest) return;
			messagesError.value = err instanceof Error ? err.message : String(err);
		} finally {
			if (request === historyRequest) messagesLoading.value = false;
		}
	}

	function clearActiveThread(threadId: string) {
		const chat = activeChat.value;
		if (!chat || chat.kind !== 'thread' || chat.item.id !== threadId) return;
		activeChat.value = null;
		messages.value = [];
		messagesError.value = null;
		sendError.value = null;
		resetLiveState();
	}

	function appendSocketMessage(msg: ISocketMessage) {
		trackUpdatesCursor(msg.updatesCursor);
		const chat = activeChat.value;
		if (!chat) return;
		if (chat.kind === 'thread' && msg.threadId && msg.threadId !== chat.item.id)
			return;
		// the message ends that member's typing
		stopTyping(msg.sender?.id);
		messages.value = [
			...messages.value,
			msg,
		];
		// the user is looking at this thread: it is read
		void markActiveRead();
	}

	function applyMessageEdited(edit: SocketMessageEditedEventPayload) {
		if (!isActiveThread(edit.threadId)) return;
		// edits can arrive out of order: keep the newest
		if ((edit.version ?? 0) < (editVersions.get(edit.id) ?? 0)) return;
		editVersions.set(edit.id, edit.version ?? 0);
		const msg = messages.value.find(({ id }) => id === edit.id);
		if (!msg) return;
		Object.assign(msg, {
			body: edit.body,
			editedAt: edit.editedAt,
		});
	}

	function applyMessageDeleted(deleted: SocketMessageDeletedEventPayload) {
		if (!isActiveThread(deleted.threadId)) return;
		messages.value = messages.value.filter(({ id }) => id !== deleted.id);
	}

	function applyReaction(change: SocketMessageReactionEventPayload) {
		if (!isActiveThread(change.threadId)) return;
		// the event is the whole bar: replace, do not merge
		reactions.value = {
			...reactions.value,
			[change.messageId]: change.reactions,
		};
	}

	function applyTyping({
		threadId,
		from,
		timeoutMs,
	}: SocketTypingEventPayload) {
		if (!isActiveThread(threadId) || !from) return;
		typing.value = {
			...typing.value,
			[from.id]: from.contact?.name || from.contact?.username || 'Someone',
		};
		clearTimeout(typingTimers.get(from.id));
		typingTimers.set(
			from.id,
			setTimeout(() => stopTyping(from.id), timeoutMs),
		);
	}

	/**
	 * Live events were missed (a drop, or `Resync`): ask what changed since the
	 * saved cursor and apply it to the open thread. Without a cursor, or when
	 * the server says the cursor is too old, re-read the thread instead.
	 */
	async function catchUp(cursor = updatesCursor) {
		const chat = activeChat.value;
		if (!cursor) {
			if (chat?.kind === 'thread') await loadHistory(chat.item);
			return;
		}
		// the user may open another chat while this is in flight
		const stillOpen = () => activeChat.value === chat;
		try {
			const result = await createUpdatesService(
				serviceConfig.value,
			).fetchUpdates(cursor);
			updatesCursor = result.cursor ?? updatesCursor;
			if (chat?.kind !== 'thread' || !stillOpen()) return;
			if (result.resync) {
				await loadHistory(chat.item);
				return;
			}
			const changes = result.threads.find(
				({ threadId }) => threadId === chat.item.id,
			);
			if (changes) applyThreadChanges(changes);
		} catch {
			if (chat?.kind === 'thread' && stillOpen()) await loadHistory(chat.item);
		}
	}

	function applyThreadChanges(changes: UpdatesThreadChanges) {
		const deleted = new Set([
			...(changes.deletedMessageIds ?? []),
			...(changes.deletedMessages ?? []).map(({ id }) => id),
		]);
		const updated = new Map(
			changes.messages.map((msg) => [
				msg.id,
				msg,
			]),
		);
		const kept = messages.value
			.filter(({ id }) => !deleted.has(id))
			.map((msg) => updated.get(msg.id) ?? msg);
		const known = new Set(kept.map(({ id }) => id));
		messages.value = [
			...kept,
			...changes.messages.filter(({ id }) => !known.has(id)),
		];
		void markActiveRead();
	}

	/** reads the open thread up to its last message */
	async function markActiveRead() {
		const chat = activeChat.value;
		const last = messages.value[messages.value.length - 1];
		if (chat?.kind !== 'thread' || !last) return;
		try {
			await chat.item.markRead({
				id: last.id,
			});
		} catch {
			// a read receipt is not worth an error banner
		}
	}

	/** called on every keystroke; sends at most once per TYPING_RESEND_MS */
	function notifyTyping() {
		const chat = activeChat.value;
		if (chat?.kind !== 'thread') return;
		const now = Date.now();
		if (now - lastTypingSentAt < TYPING_RESEND_MS) return;
		lastTypingSentAt = now;
		void chat.item
			.sendTyping({
				timeoutMs: TYPING_TIMEOUT_MS,
			})
			.catch(() => {
				// best-effort indicator
			});
	}

	async function runAction(action: () => Promise<unknown>) {
		actionError.value = null;
		try {
			await action();
		} catch (err) {
			actionError.value = err instanceof Error ? err.message : String(err);
		}
	}

	function editMessage(msg: ChatMessage, body: string) {
		return runAction(async () => {
			const { editedAt, version } = await msg.edit(body);
			// an older MessageEdited arriving after this must not undo it
			if ((version ?? 0) < (editVersions.get(msg.id) ?? 0)) return;
			editVersions.set(msg.id, version ?? 0);
			// the other members get MessageEdited; show it here right away too
			Object.assign(msg, {
				body,
				editedAt,
			});
		});
	}

	function deleteMessage(msg: ChatMessage) {
		return runAction(async () => {
			const { deletedIds = [], skipped = [] } = await msg.delete();
			if (skipped.length) {
				throw new Error(
					`not deleted: ${skipped.map(({ reason }) => reason).join(', ')}`,
				);
			}
			messages.value = messages.value.filter(
				({ id }) => !deletedIds.includes(id),
			);
		});
	}

	/** the reaction bar comes back as MessageReaction; '' clears mine */
	function toggleReaction(msg: ChatMessage, emoji: string) {
		const mine = reactions.value[msg.id]?.find(
			(reaction) => reaction.reactedByMe,
		);
		return runAction(() => msg.react(mine?.emoji === emoji ? '' : emoji));
	}

	function pressButton(
		msg: ChatMessage,
		buttonCode: string,
		callbackData?: string,
	) {
		return runAction(() =>
			msg.sendInteractiveCallback({
				buttonCode,
				callbackData,
			}),
		);
	}

	async function sendMessage(params: ChatSendParams) {
		const chat = activeChat.value;
		if (!chat) return;
		sendError.value = null;
		isSending.value = true;
		// the message ends the indicator; the next keystroke may send it again
		lastTypingSentAt = 0;
		try {
			await chat.item.sendMessage(params);
		} catch (err) {
			sendError.value = err instanceof Error ? err.message : String(err);
		} finally {
			isSending.value = false;
		}
	}

	return {
		activeChat,
		messages,
		messagesLoading,
		messagesError,
		sendError,
		isSending,
		selectThread,
		selectContact,
		clearActiveThread,
		appendSocketMessage,
		reactions,
		typing,
		applyMessageEdited,
		applyMessageDeleted,
		applyReaction,
		applyTyping,
		catchUp,
		sendMessage,
		actionError,
		notifyTyping,
		editMessage,
		deleteMessage,
		toggleReaction,
		pressButton,
	};
}
