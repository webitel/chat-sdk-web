import { createMessagesService } from '../messages/messagesService';
import type {
	MessageInteractiveCallbackParams,
	MessageSendContactParams,
	MessageSendLocationParams,
	MessageSendParams,
	MessageUploadOptions,
} from '../messages/types/Message.types';
import { isAbortedBy } from '../shared/utils/isAbortedBy';
import type {
	ChatsSocketUnsubscribe,
	IChatsSocketClient,
} from '../socket/classes/ChatsSocketClient';
import { ChatsSocketMessage } from '../socket/enums/ChatsSocketMessage.enum';
import type { IThread } from '../threads/types/Thread.types';
import { createUpdatesService } from '../updates/updatesService';
import { TimelineAction } from './enums/TimelineAction.enum';
import {
	applyActionResult,
	applyHistoryPage,
	applyReadStates,
	applySocketEvent,
	applyUpdates,
	createTimelineState,
} from './state/threadTimelineState';
import type { IThreadPreviews } from './types/ThreadPreviews.types';
import type {
	ThreadTimelineState,
	TimelineSocketEvent,
} from './types/ThreadTimelineState.types';
import { findSelfMemberId } from './utils/findSelfMemberId';
import { isUnsent } from './utils/isUnsent';
import { createPendingObjectUrls } from './utils/pendingObjectUrls';
import { toChatMessage } from './utils/toChatMessage';
import { toSendFailure } from './utils/toMessageFailure';
import {
	type TimelineSend,
	toPendingMessage,
	toRetrySend,
} from './utils/toPendingMessage';
import { findUnreadMessages } from './utils/unreadMessages';

/** What a timeline renders: the thread's state, and whether history is loading. */
export interface ThreadTimelineSnapshot extends ThreadTimelineState {
	/** a history page is being loaded */
	readonly loading: boolean;
	/** the last history load that failed, until the next one succeeds */
	readonly error?: string;
	/** the caller's member id in this thread, when `self` matched a member */
	readonly selfMemberId?: string;
	/**
	 * The first unread incoming message: where a "New messages" divider goes.
	 * Set by the first `load()`, or by a message that arrives (or a reload
	 * shows) while the view is not at the bottom (`setAtBottom`); stays put
	 * when the thread is read, until `dismissUnread()`.
	 */
	readonly unreadFromId?: string;
	/**
	 * Incoming messages after the caller's read position (theirs on the
	 * server, or what this timeline marked); 0 while it is unknown.
	 */
	readonly unreadCount: number;
}

/** Who the caller is: the account's contact (`getAccount().contact`) fits. */
export interface ThreadTimelineSelf {
	readonly id?: string;
	readonly sub?: string;
	readonly iss?: string;
}

export interface ThreadTimelineOptions {
	/** the thread to follow; only what the timeline needs from an `IThread` */
	thread: Pick<
		IThread,
		| 'id'
		| 'serviceConfig'
		| 'fetchMessageHistory'
		| 'sendMessage'
		| 'sendLocation'
		| 'sendContact'
		| 'markRead'
		| 'readStates'
		| 'members'
	>;
	/** a connected (or connecting) socket client */
	socket: Pick<IChatsSocketClient, 'onMessage' | 'onReconnected' | 'ack'>;
	/** history page size; default 50 */
	pageSize?: number;
	/**
	 * The caller, to tell their messages apart and read delivery from the
	 * other members (`getMessageDelivery`): `(await getAccount()).contact`.
	 * Matched to a member of `thread.members` by contact `id`, or by `sub`
	 * and `iss`.
	 */
	self?: ThreadTimelineSelf;
	/**
	 * The app's thread previews: told when this timeline reads the thread, so
	 * the thread list's unread count drops at once.
	 */
	previews?: Pick<IThreadPreviews, 'applyRead'>;
}

export interface IThreadTimeline {
	/** The current snapshot; a new object only after something changed. */
	getSnapshot: () => ThreadTimelineSnapshot;
	/** Called after every change; returns an unsubscribe. */
	subscribe: (listener: () => void) => () => void;
	/** Loads the newest page, replacing what is shown (unsent messages stay). */
	load: () => Promise<void>;
	/** Loads the page before the oldest message shown; nothing when `hasOlder` is false. */
	loadOlder: () => Promise<void>;
	/**
	 * Sends a message: text, files, a reply (`replyToMessageId`). It shows at
	 * once as `sending`, becomes the server's message when confirmed, or
	 * `failed`; the promise rejects on failure. `upload` reports the files'
	 * progress and can abort them (`signal`); an aborted send is removed.
	 * Its files show by object URLs until the server's copy replaces them
	 * (ADR 13).
	 */
	send: (
		params: MessageSendParams,
		upload?: MessageUploadOptions,
	) => Promise<void>;
	/** Sends a location, shown at once like `send`. */
	sendLocation: (params: MessageSendLocationParams) => Promise<void>;
	/** Sends a contact card, shown at once like `send`. */
	sendContact: (params: MessageSendContactParams) => Promise<void>;
	/**
	 * Sends a `failed` message again. One the server never got is sent as it
	 * was, files included. One the server could not deliver is sent with
	 * `retryOf`, its files by reference; the server then removes the old one.
	 * Rejects for a message that is not `failed`, or of a kind the timeline
	 * does not send (interactive, system). `upload` as for `send`.
	 */
	retry: (messageId: string, upload?: MessageUploadOptions) => Promise<void>;
	/**
	 * Removes a message the server never got (`sending` / `failed`, still
	 * under its `sendId`).
	 * A message on the server stays, failed or not: retry it instead.
	 */
	discardUnsent: (messageId: string) => void;
	edit: (messageId: string, body: string) => Promise<void>;
	delete: (messageId: string) => Promise<void>;
	/** `''` clears the caller's reaction. */
	react: (messageId: string, emoji: string) => Promise<void>;
	/** Presses a button of an interactive message; shown as its `interactiveAnswer`. */
	answerInteractive: (
		messageId: string,
		params: MessageInteractiveCallbackParams,
	) => Promise<void>;
	/**
	 * Reads the thread up to its newest message. Sends nothing when the
	 * caller's read position already has it: the thread's `readStates` (with
	 * `self`), or what this timeline marked, even if that request failed.
	 */
	markRead: () => Promise<void>;
	/**
	 * Whether the newest messages are in view; false until the view says so.
	 * While at the bottom, arriving messages never set `unreadFromId`.
	 */
	setAtBottom: (atBottom: boolean) => void;
	/**
	 * Clears `unreadFromId`. It comes back only for messages that arrive later,
	 * never for those already shown.
	 */
	dismissUnread: () => void;
	/**
	 * What changed since the last cursor seen, merged in; reloads when the
	 * server says the cursor is too old. Runs by itself on `Resync` and after
	 * the socket reconnects.
	 */
	catchUp: (cursor?: string) => Promise<void>;
	/**
	 * Stops listening to the socket and revokes the object URLs of files still
	 * shown from this client's sends; later calls change nothing.
	 */
	dispose: () => void;
}

const DEFAULT_PAGE_SIZE = 50;
/** how many older pages `load()` fetches to reach the first unread message */
const UNREAD_PAGES_BACK = 3;

/** the event names the timeline's state follows */
const timelineEvents = [
	ChatsSocketMessage.ThreadMessage,
	ChatsSocketMessage.MessageEdited,
	ChatsSocketMessage.MessageDeleted,
	ChatsSocketMessage.MessageReaction,
	ChatsSocketMessage.MessageStatus,
	ChatsSocketMessage.InteractiveCallback,
] as const;

let sendCounter = 0;
const nextSendId = () => {
	sendCounter += 1;
	return `local-${Date.now().toString(36)}-${sendCounter}`;
};

const errorMessage = (err: unknown) =>
	err instanceof Error ? err.message : String(err);

/**
 * One thread's messages kept up to date: history, the socket's events, the
 * caller's own actions, and catching up after missed events (ADR 6).
 *
 * The snapshot follows the external-store contract (`getSnapshot` /
 * `subscribe`), so it plugs into React's `useSyncExternalStore`, a Vue
 * `shallowRef` or a Svelte store. Call `load()` to start, `dispose()` when the
 * thread closes.
 */
export function createThreadTimeline({
	thread,
	socket,
	pageSize = DEFAULT_PAGE_SIZE,
	self,
	previews,
}: ThreadTimelineOptions): IThreadTimeline {
	const messagesService = createMessagesService(thread.serviceConfig);
	const updatesService = createUpdatesService(thread.serviceConfig);
	const listeners = new Set<() => void>();

	// who read what is on the thread already: shown from the start, then moved
	// forward by MessageStatus and catch-up
	let state: ThreadTimelineState = applyReadStates(
		createTimelineState(thread.id),
		thread.readStates ?? [],
	);
	let loading = false;
	let error: string | undefined;
	const selfMemberId = self
		? findSelfMemberId(thread.members, self)
		: undefined;
	let snapshot: ThreadTimelineSnapshot = {
		...state,
		loading,
		...(selfMemberId && {
			selfMemberId,
		}),
		unreadCount: 0,
	};
	let disposed = false;
	/** the caller's catch-up cursor: from history and every event that carries one */
	let updatesCursor: string | undefined;
	/** a newer load makes an older one stale */
	let loadRequest = 0;
	/** the newest `seq` this timeline sent a read for, failed or not */
	let markedReadSeq = 0;
	/** the newest `seq` acked as delivered; live messages the socket acks itself */
	let ackedSeq = 0;
	/** the object urls of the files this timeline sends (ADR 13) */
	const pendingObjectUrls = createPendingObjectUrls();
	/** who the caller is, to tell incoming messages apart */
	const owner = {
		selfMemberId,
		self,
	};
	/** where the "New messages" divider goes; kept when the thread is read */
	let unreadFromId: string | undefined;
	let unreadCount = 0;
	/** the view shows the newest messages (`setAtBottom`) */
	let atBottom = false;
	/** `unreadFromId` goes only to a message after this: seen at the bottom, or dismissed */
	let seenSeq = 0;
	/** the `load()` that sets `unreadFromId` itself once its pages are in */
	let anchoringLoad = 0;
	/** the first `load()` succeeded: later ones are reloads (catch-up), not an open */
	let loadedOnce = false;

	const publish = () => {
		const next: ThreadTimelineSnapshot = {
			...state,
			loading,
			...(error !== undefined && {
				error,
			}),
			...(selfMemberId && {
				selfMemberId,
			}),
			...(unreadFromId !== undefined && {
				unreadFromId,
			}),
			unreadCount,
		};
		snapshot = next;
		for (const listener of listeners) listener();
	};

	const oldestSent = () => state.messages.find(({ seq }) => seq !== undefined);

	const newestSent = () =>
		[
			...state.messages,
		]
			.reverse()
			.find(({ seq }) => seq !== undefined);

	/**
	 * The caller's read position: theirs on the server or what this timeline
	 * marked, whichever is newer; without their member id (not a member when
	 * the timeline was made), what this timeline marked. Unknown with neither,
	 * or without `self`.
	 */
	const readPosition = () => {
		if (!selfMemberId) {
			// own messages are told apart by `self` alone then; without it, not at all
			if (!self || !markedReadSeq) return undefined;
			return markedReadSeq;
		}
		const serverSeq = state.readStates[selfMemberId]?.readUpToSeq;
		if (serverSeq === undefined && !markedReadSeq) return undefined;
		return Math.max(serverSeq ?? 0, markedReadSeq);
	};

	/**
	 * Whether the `load()` ending now sets `unreadFromId`: the first one
	 * always (the thread opens), a reload only away from the bottom, as a
	 * live message would.
	 */
	const loadAnchors = () => !loadedOnce || !atBottom;

	/**
	 * An unread message may be older than the oldest shown: `load()` pages
	 * back for it while there is no `unreadFromId` yet and it would set one.
	 */
	const unreadBeforeShown = () => {
		const readUpToSeq = readPosition();
		const oldestSeq = oldestSent()?.seq;
		if (
			!loadAnchors() ||
			readUpToSeq === undefined ||
			oldestSeq === undefined ||
			unreadFromId !== undefined ||
			!state.hasOlder
		) {
			return false;
		}
		// seq are integers: everything after the floor is shown from floor + 1
		return oldestSeq > Math.max(readUpToSeq, seenSeq) + 1;
	};

	/**
	 * Before the first `load()` (both 0), or while a load fetches the pages it
	 * sets `unreadFromId` from; a newer load or `loadOlder` ends the hold.
	 */
	const anchorHeld = () => anchoringLoad === loadRequest;

	/**
	 * At the bottom, what is shown counts as seen, once a `load()` has set the
	 * divider from its pages.
	 */
	const markShownSeen = () => {
		if (!atBottom || anchorHeld()) return;
		seenSeq = Math.max(seenSeq, newestSent()?.seq ?? 0);
	};

	/**
	 * `unreadCount` from the read position, and `unreadFromId` when `anchor`
	 * and none is set: the first unread message after `seenSeq`, or with
	 * `fromOldestShown` the oldest message shown (the first unread one was not
	 * reached). Returns whether either changed.
	 */
	const updateUnread = ({
		anchor,
		fromOldestShown = false,
	}: {
		/** by default as a live message: away from the bottom, outside a load */
		anchor?: boolean;
		fromOldestShown?: boolean;
	} = {}) => {
		const shouldAnchor = anchor ?? (!atBottom && !anchorHeld());
		const previousCount = unreadCount;
		const previousFromId = unreadFromId;
		const readUpToSeq = readPosition();
		const unread =
			readUpToSeq === undefined
				? []
				: findUnreadMessages({
						messages: state.messages,
						owner,
						readUpToSeq,
					});
		unreadCount = unread.length;
		if (shouldAnchor && unreadFromId === undefined) {
			const firstUnread = unread.find(({ seq = 0 }) => seq > seenSeq);
			if (firstUnread) {
				const oldestShown = fromOldestShown ? oldestSent() : undefined;
				unreadFromId = (oldestShown ?? firstUnread).id;
			}
		}
		markShownSeen();
		return unreadCount !== previousCount || unreadFromId !== previousFromId;
	};

	const setState = (next: ThreadTimelineState) => {
		if (disposed || next === state) return;
		state = next;
		// a server copy replaced them, or their message went; before the
		// listeners, so one that throws cannot keep them
		pendingObjectUrls.release(state.messages);
		updateUnread();
		publish();
	};

	const setLoading = (nextLoading: boolean, nextError?: string) => {
		if (disposed) return;
		if (nextLoading === loading && nextError === error) return;
		loading = nextLoading;
		error = nextError;
		publish();
	};

	const trackCursor = (cursor: string | undefined) => {
		if (cursor) updatesCursor = cursor;
	};

	const fetchPage = async (older: boolean) => {
		const oldest = state.messages.find(({ seq }) => seq !== undefined);
		const result = await thread.fetchMessageHistory({
			size: pageSize,
			...(older &&
				oldest && {
					// false: messages older than the cursor
					cursorId: oldest.id,
					cursorBefore: false,
				}),
		});
		trackCursor(result.updatesCursor);
		const items = (result.items ?? []).map((message) =>
			toChatMessage(message, {
				threadId: thread.id,
			}),
		);
		return {
			items,
			hasOlder: Boolean(result.nextCursor?.id) || items.length >= pageSize,
		};
	};

	/**
	 * Fetched messages were not acked by the socket: confirm delivery up to the
	 * newest one. Tried again on the next load, catch-up or connect while the
	 * socket is not accepted yet.
	 */
	const ackFetched = () => {
		const seq = newestSent()?.seq;
		if (disposed || seq === undefined || seq <= ackedSeq) return;
		if (
			socket.ack({
				threadId: thread.id,
				seq,
			})
		) {
			ackedSeq = seq;
		}
	};

	/** Fetches a page and shows it; false when a newer load made it stale. */
	const showPage = async ({
		older,
		request,
	}: {
		older: boolean;
		request: number;
	}) => {
		// what the page may lack because it came after: shown from here on
		const shownWhenRequested = state.messages;
		const { items, hasOlder } = await fetchPage(older);
		if (request !== loadRequest) return false;
		setState(
			applyHistoryPage(state, items, {
				replace: !older,
				hasOlder,
				shownWhenRequested,
			}),
		);
		ackFetched();
		return true;
	};

	/**
	 * The newest page, then older ones (at most `UNREAD_PAGES_BACK`) until the
	 * first unread message is shown; `unreadFromId` is set once they are in
	 * (`loadAnchors`), on the oldest message shown when it was not reached.
	 * One `loading` throughout.
	 */
	const load = async () => {
		if (disposed) return;
		const request = ++loadRequest;
		anchoringLoad = request;
		setLoading(true, undefined);
		let shown = false;
		let failure: string | undefined;
		try {
			shown = await showPage({
				older: false,
				request,
			});
			if (!shown) return;
			for (
				let page = 0;
				page < UNREAD_PAGES_BACK && unreadBeforeShown();
				page += 1
			) {
				if (
					!(await showPage({
						older: true,
						request,
					}))
				) {
					return;
				}
			}
		} catch (err) {
			if (request !== loadRequest) return;
			failure = errorMessage(err);
		}
		anchoringLoad = 0;
		if (shown) {
			updateUnread({
				anchor: loadAnchors(),
				fromOldestShown: unreadBeforeShown(),
			});
			loadedOnce = true;
		}
		// still loading: this publishes
		setLoading(false, failure);
	};

	const loadOlder = async () => {
		if (disposed || !state.hasOlder || !state.messages.length) return;
		const request = ++loadRequest;
		setLoading(true, undefined);
		try {
			if (
				!(await showPage({
					older: true,
					request,
				}))
			) {
				return;
			}
			setLoading(false, undefined);
		} catch (err) {
			if (request !== loadRequest) return;
			setLoading(false, errorMessage(err));
		}
	};

	const catchUp = async (cursor = updatesCursor) => {
		if (disposed) return;
		if (!cursor) {
			await load();
			return;
		}
		try {
			// disposed meanwhile: setState and load() below do nothing
			const result = await updatesService.fetchUpdates(cursor);
			trackCursor(result.cursor);
			if (result.resync) {
				await load();
				return;
			}
			let next = state;
			for (const changes of result.threads) next = applyUpdates(next, changes);
			setState(next);
			ackFetched();
		} catch {
			// the cursor may be unusable: start over from the newest page
			await load();
		}
	};

	/** what each unsent message was, by `sendId`, to send it again as it was */
	const unsentSends = new Map<string, TimelineSend>();

	const dispatch = (
		send: TimelineSend,
		sendId: string,
		upload?: MessageUploadOptions,
	) => {
		switch (send.kind) {
			case 'location':
				return thread.sendLocation(send.params, {
					sendId,
				});
			case 'contact':
				return thread.sendContact(send.params, {
					sendId,
				});
			default:
				return thread.sendMessage(send.params, {
					sendId,
					...upload,
				});
		}
	};

	/**
	 * `upload` for a send that uploads files, keeping their storage ids on its
	 * message once they are in storage: the send response does not carry them,
	 * and a retry of a message the server has must send them by reference
	 * even when the server's copy never came. The caller's `onUploaded` too.
	 */
	const keepingFileIds = ({
		send,
		sendId,
		upload,
	}: {
		send: TimelineSend;
		sendId: string;
		upload?: MessageUploadOptions;
	}): MessageUploadOptions | undefined => {
		if (send.kind !== 'message' || !send.params.attachments?.files) {
			return upload;
		}
		return {
			...upload,
			onUploaded: (files) => {
				setState(
					applyActionResult(state, {
						action: TimelineAction.Uploaded,
						sendId,
						files,
					}),
				);
				upload?.onUploaded?.(files);
			},
		};
	};

	/**
	 * Shows the send as `sending` before it goes out, and as `failed` (with its
	 * failure) by the time it rejects, so a caller never loses what was sent.
	 * `dropOnFailure`: a failed attempt goes instead, for a retry whose
	 * original stays on screen.
	 */
	const sendOptimistic = async ({
		send,
		upload,
		dropOnFailure = false,
	}: {
		send: TimelineSend;
		upload?: MessageUploadOptions;
		dropOnFailure?: boolean;
	}) => {
		if (disposed) return;
		const sendId = nextSendId();
		const { replyToMessageId } = send.params;
		unsentSends.set(sendId, send);
		const pending = toPendingMessage(send, {
			threadId: thread.id,
			sendId,
			quoted: state.messages.find(({ id }) => id === replyToMessageId),
		});
		pendingObjectUrls.track(pending);
		setState(
			applyActionResult(state, {
				action: TimelineAction.Send,
				message: pending,
			}),
		);
		try {
			const response = await dispatch(
				send,
				sendId,
				keepingFileIds({
					send,
					sendId,
					upload,
				}),
			);
			unsentSends.delete(sendId);
			if (response?.id) {
				setState(
					applyActionResult(state, {
						action: TimelineAction.Sent,
						sendId,
						messageId: response.id,
					}),
				);
			}
		} catch (err) {
			// the caller cancelled it before it went out: nothing to retry; a
			// dropped attempt leaves its original to be retried instead
			const removed = dropOnFailure || isAbortedBy(err, upload?.signal);
			if (removed) unsentSends.delete(sendId);
			setState(
				applyActionResult(
					state,
					removed
						? {
								action: TimelineAction.SendAborted,
								sendId,
							}
						: {
								action: TimelineAction.SendFailed,
								sendId,
								failure: toSendFailure(err),
							},
				),
			);
			throw err;
		}
	};

	const discardUnsent = (messageId: string) => {
		const message = state.messages.find(({ id }) => id === messageId);
		if (!message || !isUnsent(message)) return;
		if (message.sendId) unsentSends.delete(message.sendId);
		setState({
			...state,
			messages: state.messages.filter((shown) => shown !== message),
		});
	};

	const retry = async (messageId: string, upload?: MessageUploadOptions) => {
		const message = state.messages.find(({ id }) => id === messageId);
		if (message?.status !== 'failed') {
			throw new Error(`Message ${messageId} has not failed`);
		}
		// the server never got it: the same send again, under a new sendId
		if (isUnsent(message)) {
			const send = message.sendId && unsentSends.get(message.sendId);
			if (!send) throw new Error(`Message ${messageId} cannot be sent again`);
			discardUnsent(messageId);
			await sendOptimistic({
				send,
				upload,
			});
			return;
		}
		// the server has it but could not deliver it: it replaces it on
		// retryOf. Until then it stays, so a failed attempt goes and the
		// original keeps its Retry: one copy, never two
		await sendOptimistic({
			send: toRetrySend(message),
			upload,
			dropOnFailure: true,
		});
	};

	const edit = async (messageId: string, body: string) => {
		const response = await messagesService.editMessage(messageId, {
			body,
		});
		setState(
			applyActionResult(state, {
				action: TimelineAction.Edit,
				messageId,
				body,
				response,
			}),
		);
	};

	const remove = async (messageId: string) => {
		const response = await messagesService.deleteMessages([
			messageId,
		]);
		setState(
			applyActionResult(state, {
				action: TimelineAction.Delete,
				messageId,
				response,
			}),
		);
	};

	const react = async (messageId: string, emoji: string) => {
		const response = await messagesService.setReaction(messageId, {
			emoji,
		});
		setState(
			applyActionResult(state, {
				action: TimelineAction.React,
				messageId,
				response,
			}),
		);
	};

	const answerInteractive = async (
		messageId: string,
		params: MessageInteractiveCallbackParams,
	) => {
		const response = await messagesService.sendInteractiveCallback(
			messageId,
			params,
		);
		setState(
			applyActionResult(state, {
				action: TimelineAction.AnswerInteractive,
				messageId,
				response,
			}),
		);
	};

	const markRead = async () => {
		const newest = newestSent();
		if (disposed || newest?.seq === undefined) return;
		const ownReadSeq =
			(selfMemberId && state.readStates[selfMemberId]?.readUpToSeq) || 0;
		if (newest.seq <= Math.max(markedReadSeq, ownReadSeq)) return;
		// kept on failure too: the same position is never sent twice
		markedReadSeq = newest.seq;
		if (updateUnread()) publish();
		await thread.markRead({
			id: newest.id,
		});
		if (selfMemberId) {
			setState(
				applyReadStates(state, [
					{
						memberId: selfMemberId,
						readUpToSeq: String(newest.seq),
					},
				]),
			);
		}
		previews?.applyRead(thread.id, newest.seq);
	};

	const onTimelineEvent =
		(name: TimelineSocketEvent['name']) => (payload: unknown) => {
			trackCursor(
				(
					payload as {
						updatesCursor?: string;
					}
				).updatesCursor,
			);
			setState(
				applySocketEvent(state, {
					name,
					payload,
				} as TimelineSocketEvent),
			);
		};

	const unsubscribes: ChatsSocketUnsubscribe[] = timelineEvents.map((name) =>
		socket.onMessage(name, onTimelineEvent(name)),
	);
	unsubscribes.push(
		// Connected carries the cursor *now*: after a drop it arrives before
		// onReconnected, so it only starts the cursor when there is none
		socket.onMessage(ChatsSocketMessage.Connected, (payload) => {
			if (!updatesCursor) {
				trackCursor(
					(
						payload as {
							updatesCursor?: string;
						}
					).updatesCursor,
				);
			}
			// a page loaded before the server accepted the socket is acked now
			ackFetched();
		}),
		socket.onMessage(ChatsSocketMessage.Resync, (payload) => {
			void catchUp(
				(
					payload as {
						cursor?: string;
					}
				).cursor ?? updatesCursor,
			);
		}),
		socket.onReconnected(() => {
			void catchUp();
		}),
	);

	return {
		getSnapshot: () => snapshot,
		subscribe: (listener) => {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		load,
		loadOlder,
		send: (params, upload) =>
			sendOptimistic({
				send: {
					kind: 'message',
					params,
				},
				upload,
			}),
		sendLocation: (params) =>
			sendOptimistic({
				send: {
					kind: 'location',
					params,
				},
			}),
		sendContact: (params) =>
			sendOptimistic({
				send: {
					kind: 'contact',
					params,
				},
			}),
		retry,
		discardUnsent,
		edit,
		delete: remove,
		react,
		answerInteractive,
		markRead,
		setAtBottom: (nextAtBottom) => {
			if (disposed || nextAtBottom === atBottom) return;
			atBottom = nextAtBottom;
			if (updateUnread()) publish();
		},
		dismissUnread: () => {
			if (disposed || unreadFromId === undefined) return;
			unreadFromId = undefined;
			seenSeq = Math.max(seenSeq, newestSent()?.seq ?? 0);
			publish();
		},
		catchUp,
		dispose: () => {
			if (disposed) return;
			disposed = true;
			for (const unsubscribe of unsubscribes) unsubscribe();
			listeners.clear();
			pendingObjectUrls.releaseAll();
		},
	};
}
