import type { MessageModel } from '../../messages/types/Message.types';
import type { SocketThreadModel } from '../../socket/types/models/SocketThreadModel.types';
import type { IThread } from '../../threads/types/Thread.types';
import type { ChatMessage } from '../types/ChatMessage.types';
import type {
	ThreadPreview,
	ThreadPreviewsSort,
} from '../types/ThreadPreviews.types';
import { toChatMessage } from '../utils/toChatMessage';
import { toNumber } from '../utils/toNumber';

/**
 * Pure steps of the thread previews: each takes a preview (or none) and
 * returns the next one, `undefined` when nothing changes. The store in
 * `createThreadPreviews` wires them to the socket.
 */

/** `fetchThreads` fields `seed()` reads; `lastMsg` is the fallback (DES-729). */
export const THREAD_PREVIEW_FIELDS: readonly string[] = Object.freeze([
	'id',
	'lastContentMsg',
	'lastMsg',
	'unreadCount',
	'updatedAt',
	'members',
	'channel',
	'queue',
]);

/** A message a row can show: `undefined` for none or a system one. */
const toContentMessage = (
	raw: IThread['lastMsg'],
	threadId: string,
): ChatMessage | undefined => {
	if (!raw?.id) return undefined;
	const message = toChatMessage(raw as MessageModel, {
		threadId,
	});
	return message.type === 'system' ? undefined : message;
};

/** A merged message's `seq` counts in its earlier thread, not in this one. */
const ownSeq = (message: ChatMessage | undefined) =>
	message?.originThreadId ? undefined : message?.seq;

/**
 * A thread as the server returned it, as a preview. `known` is the preview
 * held so far: a live message newer than the fetch stays the newest.
 */
export function toThreadPreview(
	thread: IThread & {
		id: string;
	},
	known?: ThreadPreview,
): ThreadPreview {
	const fetched = toContentMessage(
		thread.lastContentMsg ?? thread.lastMsg,
		thread.id,
	);
	const live = known?.lastMessage;
	const liveSeq = ownSeq(live);
	const fetchedSeq = ownSeq(fetched);
	const isLiveNewer =
		liveSeq !== undefined && (fetchedSeq === undefined || liveSeq > fetchedSeq);
	const lastMessage = isLiveNewer ? live : fetched;
	return {
		threadId: thread.id,
		lastMessage,
		unreadCount: thread.unreadCount ?? 0,
		updatedAt: Math.max(
			toNumber(thread.updatedAt) ?? 0,
			lastMessage?.createdAt ?? 0,
		),
		members: thread.members,
		// fetched, so a missing one is none, not unknown
		channel: thread.channel ?? null,
		queue: thread.queue ?? null,
	};
}

/**
 * A thread the socket announced (`ThreadCreated`): new, so nothing unread,
 * ordered by when it was created. `undefined` when it is held already — a
 * live message in it may have come first, and knows more.
 */
export function withCreatedThread(
	thread: Pick<SocketThreadModel, 'id' | 'createdAt'>,
	known?: ThreadPreview,
): ThreadPreview | undefined {
	if (known) return undefined;
	return {
		threadId: thread.id,
		unreadCount: 0,
		updatedAt: thread.createdAt ?? 0,
	};
}

/**
 * A live message: the thread's newest now, unread + 1 unless `mine`. A
 * thread not held yet gets an unknown unread count. A system message keeps
 * the message shown and the unread count (DES-729). `undefined` for a
 * repeat or a message older than the one shown.
 */
export function withLiveMessage(
	threadId: string,
	preview: ThreadPreview | undefined,
	message: ChatMessage,
	mine: boolean,
): ThreadPreview | undefined {
	const shown = preview?.lastMessage;
	const shownSeq = ownSeq(shown);
	if (
		shownSeq !== undefined &&
		message.seq !== undefined &&
		message.seq <= shownSeq
	) {
		return undefined;
	}
	const unread = preview?.unreadCount;
	const isSystem = message.type === 'system';
	return {
		...preview,
		threadId,
		lastMessage: isSystem ? shown : message,
		unreadCount: unread === undefined || mine || isSystem ? unread : unread + 1,
		updatedAt: Math.max(preview?.updatedAt ?? 0, message.createdAt),
	};
}

/** An edit or a deletion: shown only when it is of the newest message. */
export function withLastMessageChange(
	preview: ThreadPreview | undefined,
	messageId: string,
	change: (message: ChatMessage) => ChatMessage,
): ThreadPreview | undefined {
	if (!preview?.lastMessage || preview.lastMessage.id !== messageId) {
		return undefined;
	}
	return {
		...preview,
		lastMessage: change(preview.lastMessage),
	};
}

/**
 * Whether a read up to `upToSeq` (all when omitted) covers the newest
 * message, so nothing is left unread. A read up to the middle leaves a
 * count only the server knows; so does any when the newest message is a merged
 * one, as this thread's newest `seq` is not known then.
 */
export const readsAll = (preview: ThreadPreview, upToSeq?: number) => {
	if (upToSeq === undefined) return true;
	if (preview.lastMessage?.originThreadId) return false;
	const newestSeq = preview.lastMessage?.seq;
	return newestSeq === undefined || upToSeq >= newestSeq;
};

/** Whether a change of unread count can change the counters' `unreadChats`. */
export const changesUnreadChats = (
	before: number | undefined,
	after: number | undefined,
) => before === undefined || after === undefined || !before !== !after;

/** When the thread last had a message, else its own update time. */
const lastActivity = (preview: ThreadPreview) =>
	preview.lastMessage?.createdAt ?? preview.updatedAt ?? 0;

/** The default thread order: newest message first. */
export const compareByLastMessage: ThreadPreviewsSort = (a, b) =>
	lastActivity(b) - lastActivity(a);

/**
 * The ids of `byThread` in `sort` order; ties keep their previous place.
 * Returns `previous` itself when the order did not change.
 */
export function sortThreadIds(
	byThread: Readonly<Record<string, ThreadPreview>>,
	sort: ThreadPreviewsSort,
	previous: readonly string[],
): readonly string[] {
	const held = previous.filter((id) => id in byThread);
	const kept = new Set(held);
	const ids = [
		...held,
		...Object.keys(byThread).filter((id) => !kept.has(id)),
	];
	ids.sort((a, b) =>
		sort(byThread[a] as ThreadPreview, byThread[b] as ThreadPreview),
	);
	const same =
		ids.length === previous.length &&
		ids.every((id, index) => id === previous[index]);
	return same ? previous : ids;
}
