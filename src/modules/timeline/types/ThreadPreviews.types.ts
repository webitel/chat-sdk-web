import type { IChatsSocketClient } from '../../socket/classes/ChatsSocketClient';
import type { createThreadsService } from '../../threads/threadsService';
import type { IThread } from '../../threads/types/Thread.types';
import type {
	ThreadCountersParams,
	ThreadCountersResult,
} from '../../threads/types/ThreadManagement.types';
import type { ThreadTimelineSelf } from '../createThreadTimeline';
import type { ChatMessage } from './ChatMessage.types';

/** One thread's item in a thread list: whose it is, what changed last, and what is unread. */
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
	/** Unix ms of the thread's newest change: a message, or the thread itself */
	readonly updatedAt?: number;
	/** who is in the thread, as last fetched; `undefined` until it is */
	readonly members?: IThread['members'];
	/**
	 * The gateway or application the thread came through, as last fetched:
	 * `null` when the server returned none (an internal thread), `undefined`
	 * until fetched.
	 */
	readonly channel?: IThread['channel'] | null;
	/**
	 * The call-center queue the thread came through, as last fetched: `null`
	 * when the server returned none, `undefined` until fetched.
	 */
	readonly queue?: IThread['queue'] | null;
}

/** Orders two previews, as `Array.prototype.sort` does: negative puts `a` first. */
export type ThreadPreviewsSort = (a: ThreadPreview, b: ThreadPreview) => number;

export interface ThreadPreviewsSnapshot {
	/** by thread id; only threads seeded or heard of since */
	readonly byThread: Readonly<Record<string, ThreadPreview>>;
	/**
	 * The ids of `byThread` in list order: by `sort`, newest message first by
	 * default. The same array until the order changes.
	 */
	readonly order: readonly string[];
	/** the chat panel's tab totals, when `counters` is on and once fetched */
	readonly counters?: ThreadCountersResult;
}

type ThreadsService = ReturnType<typeof createThreadsService>;

export interface ThreadPreviewsOptions {
	/** a connected (or connecting) socket client */
	socket: Pick<IChatsSocketClient, 'onMessage' | 'onReconnected'>;
	/**
	 * Who the caller is, so their own messages are not unread. Their contact
	 * `id` is what tells their own joining and leaving a thread.
	 */
	self?: ThreadTimelineSelf;
	/**
	 * Re-fetches what the socket cannot tell: threads first heard of live,
	 * created or joined by the caller (again if that fails), every held thread after a reconnect or a return to the tab, and the
	 * counters. Without it the previews follow the socket only.
	 */
	threadsService?: Pick<ThreadsService, 'fetchThreads' | 'fetchCounters'>;
	/** Keep the tab counters (`fetchCounters`) current; needs `threadsService`. */
	counters?: boolean | ThreadCountersParams;
	/**
	 * The order of `snapshot.order`; default `compareByLastMessage`, newest
	 * message first. Wrap it to put pinned threads first, say.
	 */
	sort?: ThreadPreviewsSort;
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
	 * Adds (or resets) previews from threads as the server returned them: a
	 * `fetchThreads` page, a `fetchThread`. Each row starts from the thread's
	 * last content message, `unreadCount` and `updatedAt`; live events move it from
	 * there. Call it with every page the list fetches.
	 */
	seed: (threads: readonly IThread[]) => void;
	/**
	 * Local only, sends nothing: tells the previews the caller read the
	 * thread up to `upToSeq` (all of it when omitted), so its unread count
	 * drops at once. Reading itself is `thread.markRead` / `timeline.markRead`,
	 * which send it to the server; a timeline given `previews` calls this.
	 */
	applyRead: (threadId: string, upToSeq?: number) => void;
	/** Re-fetches every held thread and the counters now. */
	refresh: () => Promise<void>;
	/** Stops listening, drops pending re-fetches. */
	dispose: () => void;
}
