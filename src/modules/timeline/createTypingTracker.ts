import type {
	ChatsSocketUnsubscribe,
	IChatsSocketClient,
} from '../socket/classes/ChatsSocketClient';
import { ChatsSocketMessage } from '../socket/enums/ChatsSocketMessage.enum';
import type {
	ISocketMessage,
	SocketTypingEventPayload,
} from '../socket/types/ChatsSocketClientEventsPayload.types';
import type { ThreadTypingMember } from './createThreadTyping';

/** Who is typing, in every thread the socket hears about. */
export interface TypingTrackerSnapshot {
	/**
	 * By thread id, in the order they started typing. A thread with nobody
	 * typing has no entry.
	 */
	readonly byThread: Readonly<Record<string, readonly ThreadTypingMember[]>>;
}

export interface TypingTrackerOptions {
	/** a connected (or connecting) socket client */
	socket: Pick<IChatsSocketClient, 'onMessage'>;
}

export interface ITypingTracker {
	/** The current snapshot; a new object only after something changed. */
	getSnapshot: () => TypingTrackerSnapshot;
	/**
	 * Who is typing in one thread: the same array until that thread changes,
	 * so a list row rendered from it re-renders only for its own thread.
	 */
	getThread: (threadId: string) => readonly ThreadTypingMember[];
	/** Called after every change; returns an unsubscribe. */
	subscribe: (listener: () => void) => () => void;
	/** Stops listening to the socket and drops pending expiries. */
	dispose: () => void;
}

const NOBODY: readonly ThreadTypingMember[] = Object.freeze([]);

/**
 * Who is typing across all threads, from one socket subscription: for
 * "typing…" in a thread list without opening each thread. Each member
 * expires after the event's `timeoutMs`, or when their message arrives.
 * One per socket is enough; pass it to `createThreadTyping` as `tracker`
 * so the open thread reads from it too.
 */
export function createTypingTracker({
	socket,
}: TypingTrackerOptions): ITypingTracker {
	const listeners = new Set<() => void>();
	/** by `${threadId} ${memberId}` */
	const timers = new Map<string, ReturnType<typeof setTimeout>>();
	let snapshot: TypingTrackerSnapshot = {
		byThread: {},
	};
	let disposed = false;

	const timerKey = (threadId: string, memberId: string) =>
		`${threadId} ${memberId}`;

	const getThread = (threadId: string) => snapshot.byThread[threadId] ?? NOBODY;

	const setThread = (
		threadId: string,
		typing: readonly ThreadTypingMember[],
	) => {
		if (disposed) return;
		const { [threadId]: _previous, ...others } = snapshot.byThread;
		snapshot = {
			byThread: typing.length
				? {
						...others,
						[threadId]: typing,
					}
				: others,
		};
		for (const listener of listeners) listener();
	};

	const stop = (threadId: string, memberId: string) => {
		const key = timerKey(threadId, memberId);
		clearTimeout(timers.get(key));
		timers.delete(key);
		const typing = getThread(threadId);
		if (typing.some(({ member }) => member.id === memberId)) {
			setThread(
				threadId,
				typing.filter(({ member }) => member.id !== memberId),
			);
		}
	};

	const onTyping = ({
		threadId,
		from,
		previewText,
		timeoutMs,
	}: SocketTypingEventPayload) => {
		if (!threadId || !from) return;
		const entry: ThreadTypingMember = {
			member: from,
			...(previewText !== undefined && {
				previewText,
			}),
		};
		const typing = getThread(threadId);
		const index = typing.findIndex(({ member }) => member.id === from.id);
		setThread(
			threadId,
			index === -1
				? [
						...typing,
						entry,
					]
				: typing.map((shown, i) => (i === index ? entry : shown)),
		);
		const key = timerKey(threadId, from.id);
		clearTimeout(timers.get(key));
		timers.set(
			key,
			setTimeout(() => stop(threadId, from.id), timeoutMs),
		);
	};

	const unsubscribes: ChatsSocketUnsubscribe[] = [
		socket.onMessage(ChatsSocketMessage.Typing, (payload) => {
			onTyping(payload as SocketTypingEventPayload);
		}),
		// a member's message ends their typing
		socket.onMessage(ChatsSocketMessage.ThreadMessage, (payload) => {
			const { threadId, sender } = payload as ISocketMessage;
			if (threadId && sender) stop(threadId, sender.id);
		}),
	];

	return {
		getSnapshot: () => snapshot,
		getThread,
		subscribe: (listener) => {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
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
