import type { ChatsSocketUnsubscribe } from '../socket/classes/ChatsSocketClient';
import { ChatsSocketMessage } from '../socket/enums/ChatsSocketMessage.enum';
import { PageVisibilityWatcher } from '../socket/modules/pageVisibility/classes/PageVisibilityWatcher.class';
import type {
	ISocketMessage,
	ISocketThread,
	SocketMemberLeftEventPayload,
	SocketMessageDeletedEventPayload,
	SocketMessageEditedEventPayload,
	SocketMessageStatusEventPayload,
} from '../socket/types/ChatsSocketClientEventsPayload.types';
import type { IThread } from '../threads/types/Thread.types';
import {
	changesUnreadChats,
	compareByLastMessage,
	readsAll,
	sortThreadIds,
	THREAD_PREVIEW_FIELDS,
	toThreadPreview,
	withCreatedThread,
	withLastMessageChange,
	withLiveMessage,
} from './state/threadPreviewsState';
import type {
	IThreadPreviews,
	ThreadPreview,
	ThreadPreviewsOptions,
	ThreadPreviewsSnapshot,
} from './types/ThreadPreviews.types';
import {
	createRefetchQueue,
	type RefetchRequest,
} from './utils/createRefetchQueue';
import { findSelfMemberId, isSelfPeer } from './utils/findSelfMemberId';
import { isOwnMessage } from './utils/isOwnMessage';
import { toChatMessage } from './utils/toChatMessage';

const DEFAULT_REFETCH_DELAY_MS = 1000;
/** `fetchThreads` page size for re-fetching held threads by id */
const REFETCH_PAGE = 100;

/**
 * The thread list's rows kept current from one socket subscription: each
 * thread's members, channel and queue as fetched, its newest message, unread
 * count and update time, the list order,
 * and the tab counters. For a list of threads without opening each one;
 * which threads are listed, tabs and paging stay the app's.
 *
 * `seed()` it with every `fetchThreads({ fields: THREAD_PREVIEW_FIELDS })`
 * page. From there the socket moves
 * the rows: live messages move a thread forward and count up its unread,
 * the caller's reads (`applyRead`, a timeline given `previews`, or
 * `MessageStatus` `read` from the caller on another device) bring it down.
 * Only what the socket cannot tell is re-fetched, debounced, through
 * `threadsService`: a thread first heard of live, a read up to the middle,
 * what was missed while disconnected, and the counters when a thread's
 * unread state may have changed them.
 */
export function createThreadPreviews({
	socket,
	self,
	threadsService,
	counters = false,
	sort = compareByLastMessage,
	refetchDelayMs = DEFAULT_REFETCH_DELAY_MS,
	followPageVisibility = true,
}: ThreadPreviewsOptions): IThreadPreviews {
	const listeners = new Set<() => void>();
	/** by thread id: the caller's member id there */
	const selfMembers = new Map<string, string>();
	let snapshot: ThreadPreviewsSnapshot = {
		byThread: {},
		order: [],
	};
	let disposed = false;

	const countersParams =
		counters && typeof counters === 'object' ? counters : undefined;
	const keepsCounters = !!counters && !!threadsService;

	const notify = () => {
		for (const listener of listeners) listener();
	};

	const getThread = (threadId: string) => snapshot.byThread[threadId];

	const setByThread = (byThread: ThreadPreviewsSnapshot['byThread']) => {
		snapshot = {
			...snapshot,
			byThread,
			order: sortThreadIds(byThread, sort, snapshot.order),
		};
		notify();
	};

	const setThreads = (previews: readonly ThreadPreview[]) => {
		if (disposed || !previews.length) return;
		const byThread = {
			...snapshot.byThread,
		};
		for (const preview of previews) byThread[preview.threadId] = preview;
		setByThread(byThread);
	};

	const removeThread = (threadId: string) => {
		if (disposed || !getThread(threadId)) return;
		const { [threadId]: _removed, ...byThread } = snapshot.byThread;
		setByThread(byThread);
	};

	/** the caller in a thread: their member id there, when known, and their contact */
	const ownerIn = (threadId: string) => ({
		selfMemberId: selfMembers.get(threadId),
		self,
	});

	// --- re-fetches: what the socket cannot tell

	const fetchThreadsById = async (ids: readonly string[]) => {
		if (!threadsService) return;
		for (let from = 0; from < ids.length; from += REFETCH_PAGE) {
			const page = ids.slice(from, from + REFETCH_PAGE);
			const { items } = await threadsService.fetchThreads({
				ids: page,
				size: page.length,
				fields: [
					...THREAD_PREVIEW_FIELDS,
				],
			});
			seed(items ?? []);
		}
	};

	const fetchCounters = async () => {
		if (!threadsService || !keepsCounters) return;
		const result = await threadsService.fetchCounters(countersParams);
		if (disposed) return;
		snapshot = {
			...snapshot,
			counters: result,
		};
		notify();
	};

	const refetches = createRefetchQueue({
		delayMs: refetchDelayMs,
		// one failed re-fetch must not stop the other
		run: ({ ids, all, counters: withCounters }) =>
			Promise.allSettled([
				fetchThreadsById(all ? Object.keys(snapshot.byThread) : ids),
				withCounters ? fetchCounters() : undefined,
			]),
	});

	const refetch = (request: RefetchRequest) => {
		if (!threadsService) return;
		refetches.schedule({
			...request,
			counters: !!request.counters && keepsCounters,
		});
	};

	// --- the server's view

	const seed = (threads: readonly IThread[]) => {
		const previews: ThreadPreview[] = [];
		for (const thread of threads) {
			if (!thread.id) continue;
			if (self) {
				const memberId = findSelfMemberId(thread.members, self);
				if (memberId) selfMembers.set(thread.id, memberId);
			}
			previews.push(
				toThreadPreview(
					thread as IThread & {
						id: string;
					},
					getThread(thread.id),
				),
			);
		}
		setThreads(previews);
	};

	// --- live events

	const onThreadMessage = (payload: ISocketMessage) => {
		const message = toChatMessage(payload);
		const { threadId } = message;
		if (!threadId) return;
		const preview = getThread(threadId);
		const next = withLiveMessage(
			threadId,
			preview,
			message,
			isOwnMessage(ownerIn(threadId), message),
		);
		if (!next) return;
		setThreads([
			next,
		]);
		refetch({
			// a thread first heard of: the server's unread count
			ids:
				next.unreadCount === undefined
					? [
							threadId,
						]
					: [],
			// a thread just became unread, or may have
			counters:
				!preview || changesUnreadChats(preview.unreadCount, next.unreadCount),
		});
	};

	const changeLastMessage = (
		threadId: string,
		messageId: string,
		change: Parameters<typeof withLastMessageChange>[2],
	) => {
		const next = withLastMessageChange(getThread(threadId), messageId, change);
		if (next)
			setThreads([
				next,
			]);
	};

	const setUnread = (preview: ThreadPreview, unreadCount: number) => {
		if (preview.unreadCount === unreadCount) return;
		setThreads([
			{
				...preview,
				unreadCount,
			},
		]);
		refetch({
			counters: changesUnreadChats(preview.unreadCount, unreadCount),
		});
	};

	const applyRead = (threadId: string, upToSeq?: number) => {
		const preview = getThread(threadId);
		if (!preview) return;
		if (readsAll(preview, upToSeq)) {
			setUnread(preview, 0);
		} else {
			// read up to the middle: only the server knows what is left
			refetch({
				ids: [
					threadId,
				],
				counters: true,
			});
		}
	};

	const onStatus = ({
		threadId,
		status,
		member,
		upToSeq,
		unreadCount,
	}: SocketMessageStatusEventPayload) => {
		// the caller read the thread, on this device or another
		if (status !== 'read' || !isSelfPeer(member, ownerIn(threadId))) return;
		const preview = getThread(threadId);
		if (!preview) return;
		if (unreadCount !== undefined) setUnread(preview, unreadCount);
		else applyRead(threadId, upToSeq);
	};

	/**
	 * The socket's thread is not a fetched one: no channel, no queue, members
	 * as socket peers. It is fetched for what the row shows.
	 */
	const onThreadCreated = (thread: ISocketThread) => {
		if (!thread.id) return;
		if (self) {
			const memberId = findSelfMemberId(thread.members, self);
			if (memberId) selfMembers.set(thread.id, memberId);
		}
		const next = withCreatedThread(thread, getThread(thread.id));
		if (!next) return;
		setThreads([
			next,
		]);
		refetch({
			ids: [
				thread.id,
			],
			counters: true,
		});
	};

	const unsubscribes: ChatsSocketUnsubscribe[] = [
		socket.onMessage(ChatsSocketMessage.ThreadMessage, (payload) =>
			onThreadMessage(payload as ISocketMessage),
		),
		socket.onMessage(ChatsSocketMessage.MessageEdited, (payload) => {
			const { threadId, id, body, editedAt } =
				payload as SocketMessageEditedEventPayload;
			changeLastMessage(threadId, id, (message) => ({
				...message,
				body,
				editedAt,
			}));
		}),
		socket.onMessage(ChatsSocketMessage.MessageDeleted, (payload) => {
			const { threadId, id, deletedAt } =
				payload as SocketMessageDeletedEventPayload;
			changeLastMessage(threadId, id, (message) => ({
				...message,
				deleted: true,
				deletedAt,
			}));
		}),
		socket.onMessage(ChatsSocketMessage.MessageStatus, (payload) =>
			onStatus(payload as SocketMessageStatusEventPayload),
		),
		socket.onMessage(ChatsSocketMessage.ThreadCreated, (payload) =>
			onThreadCreated(payload as ISocketThread),
		),
		socket.onMessage(ChatsSocketMessage.MemberLeft, (payload) => {
			const { threadId, contactId } = payload as SocketMemberLeftEventPayload;
			if (self?.id === undefined || contactId !== self.id) return;
			removeThread(threadId);
			refetch({
				counters: true,
			});
		}),
		// missed events: what the held threads are now
		socket.onReconnected(() =>
			refetch({
				all: true,
				counters: true,
			}),
		),
	];

	const visibility = new PageVisibilityWatcher({
		onVisible: () =>
			refetch({
				all: true,
				counters: true,
			}),
	});
	if (followPageVisibility) visibility.start();

	if (keepsCounters) void fetchCounters().catch(() => undefined);

	return {
		getSnapshot: () => snapshot,
		getThread,
		subscribe: (listener) => {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		seed,
		applyRead,
		refresh: () =>
			refetches.flush({
				all: true,
				counters: keepsCounters,
			}),
		dispose: () => {
			if (disposed) return;
			disposed = true;
			for (const unsubscribe of unsubscribes) unsubscribe();
			visibility.stop();
			refetches.dispose();
			listeners.clear();
		},
	};
}
