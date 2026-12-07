import type { IChatsSocketClient } from '../socket/classes/ChatsSocketClient';
import type { SocketPeerModel } from '../socket/types/models/SocketPeerModel.types';
import type { IThread } from '../threads/types/Thread.types';
import {
	createTypingTracker,
	type ITypingTracker,
} from './createTypingTracker';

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

export type ThreadTypingOptions = {
	thread: Pick<IThread, 'id' | 'sendTyping'>;
	/** how long others show the caller's indicator; default 6000 ms (server max 30000) */
	timeoutMs?: number;
	/** `notifyTyping` sends at most once per this window; default 4000 ms */
	resendMs?: number;
} & (
	| {
			/**
			 * The app's tracker: the thread reads who is typing from it, with no
			 * socket subscription of its own. Not disposed with the thread.
			 */
			tracker: ITypingTracker;
			socket?: Pick<IChatsSocketClient, 'onMessage'>;
	  }
	| {
			/** without a `tracker`, the thread follows the socket itself */
			socket: Pick<IChatsSocketClient, 'onMessage'>;
			tracker?: undefined;
	  }
);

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
 * `subscribe` / `dispose`. Pass the app's `createTypingTracker` as `tracker`
 * when a thread list shows typing too: one socket subscription for both.
 */
export function createThreadTyping({
	thread,
	socket,
	tracker: sharedTracker,
	timeoutMs = DEFAULT_TIMEOUT_MS,
	resendMs = DEFAULT_RESEND_MS,
}: ThreadTypingOptions): IThreadTyping {
	// without the app's tracker, one of its own: the same rules either way
	const tracker =
		sharedTracker ??
		createTypingTracker({
			socket: socket as Pick<IChatsSocketClient, 'onMessage'>,
		});
	const listeners = new Set<() => void>();
	let snapshot: ThreadTypingSnapshot = {
		typing: tracker.getThread(thread.id),
	};
	/** when typing was last sent; `undefined`: not sent since the last stop */
	let lastSentAt: number | undefined;
	let disposed = false;

	// the tracker changes for every thread; this one tells only about its own
	const unsubscribe = tracker.subscribe(() => {
		const typing = tracker.getThread(thread.id);
		if (disposed || typing === snapshot.typing) return;
		snapshot = {
			typing,
		};
		for (const listener of listeners) listener();
	});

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
			unsubscribe();
			if (!sharedTracker) tracker.dispose();
			listeners.clear();
		},
	};
}
