import type { MessageModel } from '../messages/types/Message.types';
import type {
	ChatsSocketUnsubscribe,
	IChatsSocketClient,
} from '../socket/classes/ChatsSocketClient';
import { ChatsSocketMessage } from '../socket/enums/ChatsSocketMessage.enum';
import { PageVisibilityWatcher } from '../socket/modules/pageVisibility/classes/PageVisibilityWatcher.class';
import type {
	ISocketMessage,
	SocketMemberLeftEventPayload,
	SocketMessageDeletedEventPayload,
	SocketMessageEditedEventPayload,
	SocketMessageStatusEventPayload,
} from '../socket/types/ChatsSocketClientEventsPayload.types';
import type { createThreadsService } from '../threads/threadsService';
import type { IThread } from '../threads/types/Thread.types';
import type {
	ThreadCountersParams,
	ThreadCountersResult,
} from '../threads/types/ThreadManagement.types';
import type { ThreadTimelineSelf } from './createThreadTimeline';
import type { ChatMessage } from './types/ChatMessage.types';
import { findSelfMemberId, isSelfPeer } from './utils/findSelfMemberId';
import { toChatMessage } from './utils/toChatMessage';
import { toNumber } from './utils/toNumber';

/** One thread's row in a thread list: what changed last, and what is unread. */
export interface ThreadPreview {
	readonly threadId: string;
	/** the newest message, as the timeline shows it; `deleted` once deleted */
	readonly lastMessage?: ChatMessage;
	/**
	 * The caller's unread messages, from the server and counted up from live
	 * messages since. `undefined` until the server's count is known: a thread
	 * first heard of from the socket is fetched for it.
	 */
	readonly unreadCount?: number;
	/** Unix ms of the newest change: the list's sort key */
	readonly updatedAt?: number;
}

export interface ThreadPreviewsSnapshot {
	/** by thread id; only threads seeded or heard of since */
	readonly byThread: Readonly<Record<string, ThreadPreview>>;
	/** the chat panel's tab totals, when `counters` is on and once fetched */
	readonly counters?: ThreadCountersResult;
}

type ThreadsService = ReturnType<typeof createThreadsService>;

export interface ThreadPreviewsOptions {
	/** a connected (or connecting) socket client */
	socket: Pick<IChatsSocketClient, 'onMessage' | 'onReconnected'>;
	/** Who the caller is, so their own messages are not unread. */
	self?: ThreadTimelineSelf;
	/**
	 * Re-fetches what the socket cannot tell: threads first heard of live,
	 * every held thread after a reconnect or a return to the tab, and the
	 * counters. Without it the previews follow the socket only.
	 */
	threadsService?: Pick<ThreadsService, 'fetchThreads' | 'fetchCounters'>;
	/** Keep the tab counters (`fetchCounters`) current; needs `threadsService`. */
	counters?: boolean | ThreadCountersParams;
	/** How long changes gather before the re-fetches run; default 1000 ms. */
	refetchDelayMs?: number;
	/** Re-fetch held threads when the tab becomes visible again; default `true`. */
	followPageVisibility?: boolean;
}

export interface IThreadPreviews {
	/** The current snapshot; a new object only after something changed. */
	getSnapshot: () => ThreadPreviewsSnapshot;
	/** One thread's preview: the same object until that thread changes. */
	getThread: (threadId: string) => ThreadPreview | undefined;
	/** Called after every change; returns an unsubscribe. */
	subscribe: (listener: () => void) => () => void;
	/**
	 * Takes the server's view of these threads (a `fetchThreads` page, a
	 * `fetchThread`): their newest message, unread count and update time.
	 */
	seed: (threads: readonly IThread[]) => void;
	/**
	 * The caller read the thread up to `upToSeq` (all of it when omitted):
	 * its unread count drops to 0 when that covers the newest message. The
	 * timeline calls it when given `previews`.
	 */
	markRead: (threadId: string, upToSeq?: number) => void;
	/** Re-fetches every held thread and the counters now. */
	refresh: () => Promise<void>;
	/** Stops listening, drops pending re-fetches. */
	dispose: () => void;
}

const DEFAULT_REFETCH_DELAY_MS = 1000;
/** `fetchThreads` page size for re-fetching held threads by id */
const REFETCH_PAGE = 100;

/**
 * The thread list's rows kept current from one socket subscription: each
 * thread's newest message, unread count and update time, plus the tab
 * counters. For a list of threads without opening each one; the list itself
 * (which threads, their order, tabs, paging) stays the app's.
 *
 * `seed()` it with every `fetchThreads` page. Live messages move a thread's
 * preview forward and count up its unread; the caller's reads, here
 * (`markRead`, or a timeline given `previews`) or on another device when the
 * server reports them (`MessageStatus` `read` from the caller), bring it down.
 * What the socket cannot tell is re-fetched, debounced, through
 * `threadsService`.
 */
export function createThreadPreviews({
	socket,
	self,
	threadsService,
	counters = false,
	refetchDelayMs = DEFAULT_REFETCH_DELAY_MS,
	followPageVisibility = true,
}: ThreadPreviewsOptions): IThreadPreviews {
	const listeners = new Set<() => void>();
	/** by thread id: the caller's member id there */
	const selfMembers = new Map<string, string>();
	let snapshot: ThreadPreviewsSnapshot = {
		byThread: {},
	};
	let disposed = false;

	const countersParams =
		counters && typeof counters === 'object' ? counters : undefined;
	const keepsCounters = !!counters && !!threadsService;

	const notify = () => {
		for (const listener of listeners) listener();
	};

	const getThread = (threadId: string) => snapshot.byThread[threadId];

	const setThreads = (previews: readonly ThreadPreview[]) => {
		if (disposed || !previews.length) return;
		const byThread = {
			...snapshot.byThread,
		};
		for (const preview of previews) byThread[preview.threadId] = preview;
		snapshot = {
			...snapshot,
			byThread,
		};
		notify();
	};

	const removeThread = (threadId: string) => {
		if (disposed || !getThread(threadId)) return;
		const { [threadId]: _removed, ...byThread } = snapshot.byThread;
		snapshot = {
			...snapshot,
			byThread,
		};
		notify();
	};

	const isMine = (threadId: string, message: ChatMessage) =>
		!!self &&
		isSelfPeer(
			message.sender,
			self,
			new Set(
				[
					selfMembers.get(threadId),
				].filter((id): id is string => !!id),
			),
		);

	// --- debounced re-fetches: unknown threads, all held threads, counters

	const pendingIds = new Set<string>();
	let pendingAll = false;
	let pendingCounters = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let running: Promise<void> | undefined;

	const fetchThreadsById = async (ids: readonly string[]) => {
		if (!threadsService) return;
		for (let from = 0; from < ids.length; from += REFETCH_PAGE) {
			const page = ids.slice(from, from + REFETCH_PAGE);
			const { items } = await threadsService.fetchThreads({
				ids: page,
				size: page.length,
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

	const runRefetches = async () => {
		timer = undefined;
		const ids = pendingAll
			? Object.keys(snapshot.byThread)
			: [
					...pendingIds,
				];
		const withCounters = pendingCounters;
		pendingIds.clear();
		pendingAll = false;
		pendingCounters = false;
		// one failed re-fetch must not stop the next: the next change retries
		await Promise.allSettled([
			fetchThreadsById(ids),
			withCounters ? fetchCounters() : undefined,
		]);
	};

	const scheduleRefetch = ({
		ids = [],
		all = false,
		withCounters = true,
	}: {
		ids?: readonly string[];
		all?: boolean;
		withCounters?: boolean;
	}) => {
		if (disposed || !threadsService) return;
		for (const id of ids) pendingIds.add(id);
		pendingAll ||= all;
		pendingCounters ||= withCounters && keepsCounters;
		if (!pendingIds.size && !pendingAll && !pendingCounters) return;
		if (timer) return;
		timer = setTimeout(() => {
			running = runRefetches();
		}, refetchDelayMs);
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
			const lastMessage = thread.lastMsg?.id
				? toChatMessage(thread.lastMsg as MessageModel, {
						threadId: thread.id,
					})
				: undefined;
			const known = getThread(thread.id)?.lastMessage;
			// a live message newer than this fetch stays the newest
			const newest =
				known?.seq !== undefined &&
				(lastMessage?.seq === undefined || known.seq > lastMessage.seq)
					? known
					: lastMessage;
			previews.push({
				threadId: thread.id,
				lastMessage: newest,
				unreadCount: thread.unreadCount ?? 0,
				updatedAt: Math.max(
					toNumber(thread.updatedAt) ?? 0,
					newest?.createdAt ?? 0,
				),
			});
		}
		setThreads(previews);
	};

	// --- live events

	const onThreadMessage = (payload: ISocketMessage) => {
		const message = toChatMessage(payload);
		const { threadId } = message;
		if (!threadId) return;
		const preview = getThread(threadId);
		const shown = preview?.lastMessage;
		// already the newest, or older: a repeat or a late echo
		if (
			shown?.seq !== undefined &&
			message.seq !== undefined &&
			message.seq <= shown.seq
		) {
			return;
		}
		const mine = isMine(threadId, message);
		setThreads([
			{
				threadId,
				lastMessage: message,
				unreadCount:
					preview?.unreadCount === undefined
						? undefined
						: mine
							? preview.unreadCount
							: preview.unreadCount + 1,
				updatedAt: Math.max(preview?.updatedAt ?? 0, message.createdAt),
			},
		]);
		scheduleRefetch({
			ids:
				preview?.unreadCount === undefined
					? [
							threadId,
						]
					: [],
		});
	};

	const updateLastMessage = (
		threadId: string,
		messageId: string,
		change: (message: ChatMessage) => ChatMessage,
	) => {
		const preview = getThread(threadId);
		if (preview?.lastMessage?.id !== messageId) return;
		setThreads([
			{
				...preview,
				lastMessage: change(preview.lastMessage),
			},
		]);
	};

	const onEdited = ({
		threadId,
		id,
		body,
		editedAt,
	}: SocketMessageEditedEventPayload) =>
		updateLastMessage(threadId, id, (message) => ({
			...message,
			body,
			editedAt,
		}));

	const onDeleted = ({
		threadId,
		id,
		deletedAt,
	}: SocketMessageDeletedEventPayload) =>
		updateLastMessage(threadId, id, (message) => ({
			...message,
			deleted: true,
			deletedAt,
		}));

	const onStatus = ({
		threadId,
		status,
		member,
		upToSeq,
		unreadCount,
	}: SocketMessageStatusEventPayload) => {
		// the caller read the thread, on this device or another
		if (
			status !== 'read' ||
			!self ||
			!isSelfPeer(
				member,
				self,
				new Set(
					[
						selfMembers.get(threadId),
					].filter((id): id is string => !!id),
				),
			)
		) {
			return;
		}
		const preview = getThread(threadId);
		if (!preview) return;
		if (unreadCount !== undefined) {
			setUnread(preview, unreadCount);
		} else {
			markRead(threadId, upToSeq);
		}
	};

	const setUnread = (preview: ThreadPreview, unreadCount: number) => {
		if (preview.unreadCount === unreadCount) return;
		setThreads([
			{
				...preview,
				unreadCount,
			},
		]);
		scheduleRefetch({});
	};

	const markRead = (threadId: string, upToSeq?: number) => {
		const preview = getThread(threadId);
		if (!preview) return;
		const newestSeq = preview.lastMessage?.seq;
		if (
			upToSeq === undefined ||
			newestSeq === undefined ||
			upToSeq >= newestSeq
		) {
			setUnread(preview, 0);
		} else {
			// read up to the middle: only the server knows what is left
			scheduleRefetch({
				ids: [
					threadId,
				],
			});
		}
	};

	const onMemberLeft = ({
		threadId,
		contactId,
	}: SocketMemberLeftEventPayload) => {
		if (self?.id !== undefined && contactId === self.id) {
			removeThread(threadId);
			scheduleRefetch({});
		}
	};

	const unsubscribes: ChatsSocketUnsubscribe[] = [
		socket.onMessage(ChatsSocketMessage.ThreadMessage, (payload) =>
			onThreadMessage(payload as ISocketMessage),
		),
		socket.onMessage(ChatsSocketMessage.MessageEdited, (payload) =>
			onEdited(payload as SocketMessageEditedEventPayload),
		),
		socket.onMessage(ChatsSocketMessage.MessageDeleted, (payload) =>
			onDeleted(payload as SocketMessageDeletedEventPayload),
		),
		socket.onMessage(ChatsSocketMessage.MessageStatus, (payload) =>
			onStatus(payload as SocketMessageStatusEventPayload),
		),
		socket.onMessage(ChatsSocketMessage.ThreadCreated, (payload) => {
			seed([
				payload as IThread,
			]);
			scheduleRefetch({});
		}),
		socket.onMessage(ChatsSocketMessage.MemberLeft, (payload) =>
			onMemberLeft(payload as SocketMemberLeftEventPayload),
		),
		// missed events: what the held threads are now
		socket.onReconnected(() =>
			scheduleRefetch({
				all: true,
			}),
		),
	];

	const visibility = new PageVisibilityWatcher({
		onVisible: () =>
			scheduleRefetch({
				all: true,
			}),
	});
	if (followPageVisibility) visibility.start();

	if (keepsCounters) void fetchCounters().catch(() => undefined);

	const refresh = async () => {
		if (timer) clearTimeout(timer);
		pendingAll = true;
		pendingCounters = keepsCounters;
		await running;
		running = runRefetches();
		await running;
	};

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
		markRead,
		refresh,
		dispose: () => {
			if (disposed) return;
			disposed = true;
			for (const unsubscribe of unsubscribes) unsubscribe();
			visibility.stop();
			if (timer) clearTimeout(timer);
			listeners.clear();
		},
	};
}
