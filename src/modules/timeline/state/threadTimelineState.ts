import isEqual from 'lodash/isEqual';

import type { MessageUploadedFile } from '../../messages/types/Message.types';
import { ChatsSocketMessage } from '../../socket/enums/ChatsSocketMessage.enum';
import type { ThreadModel } from '../../threads/types/Thread.types';
import type { UpdatesThreadChanges } from '../../updates/types/Updates.types';
import { ChatMessageFailureCode } from '../enums/ChatMessageFailureCode.enum';
import { TimelineAction } from '../enums/TimelineAction.enum';
import type {
	ChatMessage,
	ChatMessageInteractiveAnswer,
	ChatMessageReaction,
} from '../types/ChatMessage.types';
import type {
	ThreadMemberReadState,
	ThreadTimelineState,
	TimelineActionResult,
	TimelineSocketEvent,
} from '../types/ThreadTimelineState.types';
import { isUnsent } from '../utils/isUnsent';
import { omitUndefined } from '../utils/omitUndefined';
import { toChatMessage, toInteractiveAnswer } from '../utils/toChatMessage';
import { toMessageFailure } from '../utils/toMessageFailure';
import { toNumber } from '../utils/toNumber';

const isPending = (message: ChatMessage) =>
	message.status === 'sending' || message.status === 'failed';

type SequencedMessage = ChatMessage & {
	readonly seq: number;
};

const isSequenced = (message: ChatMessage): message is SequencedMessage =>
	message.seq !== undefined;

const bySeq = (earlier: SequencedMessage, later: SequencedMessage) =>
	earlier.seq - later.seq;

const byCreatedAt = (earlier: ChatMessage, later: ChatMessage) =>
	earlier.createdAt - later.createdAt;

/**
 * Whether `message` stays above `placed`, by what `placedAfter` says was above
 * it: messages up to its `seq`, and the caller's earlier sends once resolved
 * (a `seq`, or placed themselves without waiting for `placed`).
 */
const staysAbove = ({
	message,
	placed,
}: {
	message: ChatMessage;
	placed: ChatMessage & Required<Pick<ChatMessage, 'placedAfter'>>;
}) => {
	const { seq, sendIds } = placed.placedAfter;
	if (message.sendId && sendIds.includes(message.sendId)) {
		return (
			isSequenced(message) ||
			(!!message.placedAfter &&
				!(placed.sendId && message.placedAfter.sendIds.includes(placed.sendId)))
		);
	}
	return isSequenced(message) && seq !== undefined && message.seq <= seq;
};

const isPlaced = (
	message: ChatMessage,
): message is ChatMessage & Required<Pick<ChatMessage, 'placedAfter'>> =>
	!isSequenced(message) && message.placedAfter !== undefined;

/**
 * Oldest first by `seq`; messages on their way (sending, just sent) last, in
 * the order this client made them. A failed message without a `seq` yet
 * (rejected, or failed before its server copy came) never moves: it stays
 * below what was above it when it failed and above any message that came
 * since. No client time is compared with server time.
 */
const orderMessages = (messages: readonly ChatMessage[]): ChatMessage[] => {
	const unsequenced = messages
		.filter((message) => !isSequenced(message))
		.sort(byCreatedAt);
	const ordered: ChatMessage[] = [
		...messages.filter(isSequenced).sort(bySeq),
		...unsequenced.filter((message) => !isPlaced(message)),
	];
	// in the order they were made: one shown above another is placed first
	for (const placed of unsequenced.filter(isPlaced)) {
		let insertAt = 0;
		for (const [index, message] of ordered.entries()) {
			if (
				staysAbove({
					message,
					placed,
				})
			) {
				insertAt = index + 1;
			} else if (isSequenced(message)) {
				// it came since: it and everything after it stay below
				break;
			}
		}
		ordered.splice(insertAt, 0, placed);
	}
	return ordered;
};

/**
 * `message` placed below the history a page brings, when it failed before
 * any was shown: the newest `seq` of the page that was not shown yet (one
 * shown already came live, after it failed).
 */
const placeBelowHistory = ({
	messages,
	page,
}: {
	messages: readonly ChatMessage[];
	page: readonly ChatMessage[];
}): readonly ChatMessage[] => {
	const shown = new Set(messages.map(({ id }) => id));
	const newest = page
		.filter(({ id }) => !shown.has(id))
		.reduce<number | undefined>(
			(latest, { seq }) => laterSeq(latest, seq),
			undefined,
		);
	if (newest === undefined) return messages;
	return messages.map((message) =>
		isPlaced(message) && message.placedAfter.seq === undefined
			? {
					...message,
					placedAfter: {
						...message.placedAfter,
						seq: newest,
					},
				}
			: message,
	);
};

/** a copy with a `seq` places the message: `placedAfter` goes */
const withoutPlaceOnceSequenced = (message: ChatMessage): ChatMessage => {
	if (!isSequenced(message) || !message.placedAfter) return message;
	const { placedAfter: _placedAfter, ...rest } = message;
	return rest;
};

/**
 * `previous` itself when `next` holds the same content, else `next` (without
 * its `undefined` keys).
 *
 * Same object, not just same data: a row memoised on its message (React
 * `memo`, Vue `v-memo`, a `===` check) re-renders only when it gets a new
 * object, so an update that changes nothing hands back the object shown.
 */
const reuseIfUnchanged = (previous: ChatMessage, next: ChatMessage) => {
	// a merge leaves keys `undefined` (`reactions: undefined`), and `isEqual`
	// counts keys: without them, equal content compares equal
	const compacted = omitUndefined(next);
	return isEqual(previous, compacted) ? previous : compacted;
};

/**
 * `message` with the storage ids of its files, in the order they were sent:
 * what a retry sends them again by, should the server's copy never come.
 * Unchanged unless there is one id per file: matched by position, a list of
 * another length would give a file another one's id.
 */
const withFileIds = ({
	message,
	files,
}: {
	message: ChatMessage;
	files: readonly MessageUploadedFile[];
}): ChatMessage => {
	const shown = message.images ?? message.documents ?? [];
	if (shown.length !== files.length) return message;
	const idAt = (index: number) => files[index]?.id;
	return {
		...message,
		...(message.images && {
			images: message.images.map((image, index) => ({
				...image,
				id: idAt(index) ?? image.id,
			})),
		}),
		...(message.documents && {
			documents: message.documents.map((document, index) => ({
				...document,
				id: idAt(index) ?? document.id,
			})),
		}),
	};
};

/** an unsent message by the `sendId` it was sent with */
const findPending = (state: ThreadTimelineState, sendId: string) =>
	state.messages.find(
		(message) => isPending(message) && message.sendId === sendId,
	);

const removePending = (state: ThreadTimelineState, sendId: string) =>
	setMessages(
		state,
		state.messages.filter(
			(message) => !(isPending(message) && message.sendId === sendId),
		),
	);

/**
 * Puts `messages` on the state as they are: the caller has built the whole
 * list. Returns `state` itself when every message is the object already
 * shown, so a no-op is not a change. `upsertMessages` merges into the list.
 */
const setMessages = (
	state: ThreadTimelineState,
	messages: readonly ChatMessage[],
): ThreadTimelineState =>
	messages.length === state.messages.length &&
	messages.every((message, i) => message === state.messages[i])
		? state
		: {
				...state,
				messages,
			};

/**
 * Where a server copy of a message comes from. History and catch-up carry the
 * members it did not reach (`failures`); the socket's `ThreadMessage` does not.
 */
type ServerCopySource = 'rest' | 'socket';

/**
 * The `status` / `failure` a message has once a server copy of it is merged:
 * the copy's `failed`, else none, as the server has it. A socket copy cannot
 * tell that a failure is gone: one the server reported for its id stays.
 */
const failedAfterCopy = ({
	existing,
	incoming,
	source,
}: {
	existing: ChatMessage;
	incoming: ChatMessage;
	source: ServerCopySource;
}): Pick<ChatMessage, 'status' | 'failure'> => {
	if (incoming.status === 'failed') {
		return {
			status: 'failed',
			failure: incoming.failure,
		};
	}
	if (
		source === 'socket' &&
		existing.status === 'failed' &&
		!isUnsent(existing)
	) {
		return {
			status: 'failed',
			failure: existing.failure,
		};
	}
	return {};
};

/** a server copy of a message replaces what is shown, keeping what the copy lacks */
const mergeServerMessage = ({
	existing,
	incoming,
	source,
}: {
	existing: ChatMessage;
	incoming: ChatMessage;
	source: ServerCopySource;
}): ChatMessage => {
	// the server has the message: it is no longer `sending`, and is `failed`
	// only as `failedAfterCopy` says
	const { status: _status, failure: _failure, ...rest } = existing;
	const outcome = failedAfterCopy({
		existing,
		incoming,
		source,
	});
	// a copy with files replaces the shown ones whole, edited or not: a send's
	// images come back as documents (ADR 5), its object urls go (ADR 13)
	const files = (incoming.images || incoming.documents) && {
		images: incoming.images,
		documents: incoming.documents,
	};
	// an edit applied earlier may be newer than the copy (history has no version)
	if ((existing.version ?? 0) > (incoming.version ?? 0)) {
		return reuseIfUnchanged(existing, {
			...rest,
			...files,
			...outcome,
		});
	}
	return reuseIfUnchanged(existing, {
		...rest,
		...files,
		...incoming,
		status: outcome.status,
		failure: outcome.failure,
		// the socket's copy has no reaction bar: keep the one we have
		reactions: incoming.reactions ?? existing.reactions,
		deleted: incoming.deleted ?? existing.deleted,
		deletedAt: incoming.deletedAt ?? existing.deletedAt,
	});
};

/** where `message` is shown: by `id`, or as the unsent message it confirms (same `sendId`) */
const findShownIndex = (
	messages: readonly ChatMessage[],
	message: ChatMessage,
) => {
	const byId = messages.findIndex(({ id }) => id === message.id);
	if (byId !== -1 || !message.sendId) return byId;
	return messages.findIndex(
		(shown) => isPending(shown) && shown.sendId === message.sendId,
	);
};

/**
 * Merges messages into the list (a history page, a socket message, catch-up,
 * a send): one not shown yet is added, one shown is merged with its copy.
 * Unlike `setMessages`, it never drops a message.
 */
const upsertMessages = ({
	state,
	incoming,
	source = 'rest',
}: {
	state: ThreadTimelineState;
	incoming: readonly ChatMessage[];
	source?: ServerCopySource;
}): ThreadTimelineState => {
	if (!incoming.length) return state;
	const messages = [
		...state.messages,
	];
	// sorting is needed only when a message is added or its seq changed
	let reorder = false;
	for (const raw of incoming) {
		// an `undefined` key would erase the shown value in the merge
		const message = omitUndefined(raw);
		const index = findShownIndex(messages, message);
		if (index === -1) {
			messages.push(message);
			reorder = true;
			continue;
		}
		const shown = messages[index];
		const merged = withoutPlaceOnceSequenced(
			mergeServerMessage({
				existing: shown,
				incoming: message,
				source,
			}),
		);
		if (merged === shown) continue;
		reorder ||= merged.seq !== shown.seq;
		messages[index] = merged;
	}
	return setMessages(state, reorder ? orderMessages(messages) : messages);
};

const updateMessage = (
	state: ThreadTimelineState,
	messageId: string,
	update: (message: ChatMessage) => ChatMessage,
): ThreadTimelineState => {
	const index = state.messages.findIndex(({ id }) => id === messageId);
	// not an error: events and responses also come for messages outside the
	// loaded pages (older history), or removed meanwhile; nothing to update
	if (index === -1) return state;
	const next = reuseIfUnchanged(
		state.messages[index],
		update(state.messages[index]),
	);
	if (next === state.messages[index]) return state;
	const messages = [
		...state.messages,
	];
	messages[index] = next;
	return setMessages(state, messages);
};

const removeMessage = (
	state: ThreadTimelineState,
	messageId: string,
): ThreadTimelineState =>
	setMessages(
		state,
		state.messages.filter(({ id }) => id !== messageId),
	);

/**
 * What `message` is shown below in `messages`: the newest `seq` and the
 * caller's sends without one (on their way, or failed above it).
 */
const shownAbove = ({
	messages,
	message,
}: {
	messages: readonly ChatMessage[];
	message: ChatMessage;
}): NonNullable<ChatMessage['placedAfter']> => {
	const above = messages.slice(0, messages.indexOf(message));
	return {
		seq: above.findLast(isSequenced)?.seq,
		sendIds: above.flatMap(({ seq, sendId }) =>
			seq === undefined && sendId
				? [
						sendId,
					]
				: [],
		),
	};
};

/**
 * A message fails. One without a `seq` yet (rejected, or failed before its
 * server copy came) keeps the place it failed at: `placedAfter`.
 */
const markFailed = ({
	state,
	messageId,
	failure,
}: {
	state: ThreadTimelineState;
	messageId: string;
	failure: ChatMessage['failure'];
}): ThreadTimelineState => {
	const next = updateMessage(state, messageId, (message) => ({
		...message,
		status: 'failed',
		failure,
		// a repeated failure (one per member) keeps the first place
		...(!isSequenced(message) &&
			!message.placedAfter && {
				placedAfter: shownAbove({
					messages: state.messages,
					message,
				}),
			}),
	}));
	return next === state
		? state
		: setMessages(next, orderMessages(next.messages));
};

/**
 * The pressed button replaces an earlier one. The same button again keeps
 * what is known already: the caller's own response has no `reactedBy`.
 */
const setInteractiveAnswer = (
	state: ThreadTimelineState,
	messageId: string,
	reply: ChatMessageInteractiveAnswer,
) =>
	updateMessage(state, messageId, (message) => ({
		...message,
		interactiveAnswer: {
			...(message.interactiveAnswer?.buttonCode === reply.buttonCode &&
				message.interactiveAnswer),
			...omitUndefined(reply),
		},
	}));

/**
 * A deletion: a message replaced by its retry (`replacedBy`) disappears; any
 * other stays as a tombstone (`deleted: true`), which the app may hide. A
 * tombstone is not `failed`: there is nothing left to retry.
 */
const applyDeletion = (
	state: ThreadTimelineState,
	{
		id,
		deletedAt,
		replacedBy,
	}: {
		id: string;
		deletedAt?: number;
		replacedBy?: string;
	},
): ThreadTimelineState =>
	replacedBy
		? removeMessage(state, id)
		: updateMessage(state, id, ({ status, failure: _failure, ...message }) => ({
				...message,
				status: status === 'failed' ? undefined : status,
				deleted: true,
				deletedAt: deletedAt ?? message.deletedAt,
			}));

/** an edit with a lower `version` than the one shown is older: ignored */
const applyEdit = (
	state: ThreadTimelineState,
	{
		id,
		body,
		editedAt,
		version,
	}: {
		id: string;
		body: string;
		editedAt?: number;
		version?: number;
	},
): ThreadTimelineState =>
	updateMessage(state, id, (message) =>
		(version ?? 0) < (message.version ?? 0)
			? message
			: {
					...message,
					body,
					editedAt: editedAt ?? message.editedAt,
					version: version ?? message.version,
				},
	);

/** the later of two seqs; `undefined` while neither is known */
const laterSeq = (a?: number, b?: number) =>
	a === undefined ? b : b === undefined ? a : Math.max(a, b);

/** one member's read state as REST sends it (int64 strings) */
type ThreadReadStateModel = NonNullable<ThreadModel['readStates']>[number];

const setReadState = (
	state: ThreadTimelineState,
	memberId: string,
	update: ThreadMemberReadState,
): ThreadTimelineState => {
	const previous = state.readStates[memberId] ?? {};
	// read positions only move forward; what a member read reached them
	const readUpToSeq = laterSeq(previous.readUpToSeq, update.readUpToSeq);
	const next = {
		readUpToSeq,
		deliveredUpToSeq: laterSeq(
			laterSeq(previous.deliveredUpToSeq, update.deliveredUpToSeq),
			readUpToSeq,
		),
	};
	if (
		next.readUpToSeq === previous.readUpToSeq &&
		next.deliveredUpToSeq === previous.deliveredUpToSeq
	) {
		return state;
	}
	return {
		...state,
		readStates: {
			...state.readStates,
			[memberId]: next,
		},
	};
};

/**
 * The caller's own reaction changed: the response has only the caller's
 * emoji, so the bar is adjusted by one. The next `MessageReaction` event
 * replaces the whole bar anyway.
 */
const adjustOwnReaction = (
	reactions: readonly ChatMessageReaction[] = [],
	emoji: string,
): ChatMessageReaction[] => {
	const withoutMine = reactions
		.map((reaction) =>
			reaction.reactedByMe
				? {
						...reaction,
						count: reaction.count - 1,
						reactedByMe: false,
					}
				: reaction,
		)
		.filter(({ count }) => count > 0);
	if (!emoji) return withoutMine;
	const index = withoutMine.findIndex((reaction) => reaction.emoji === emoji);
	if (index === -1) {
		return [
			...withoutMine,
			{
				emoji,
				count: 1,
				reactedByMe: true,
			},
		];
	}
	return withoutMine.map((reaction, i) =>
		i === index
			? {
					...reaction,
					count: reaction.count + 1,
					reactedByMe: true,
				}
			: reaction,
	);
};

/** An empty timeline for one thread. */
export function createTimelineState(threadId: string): ThreadTimelineState {
	return {
		threadId,
		messages: [],
		readStates: {},
		hasOlder: true,
	};
}

/**
 * Whether `replace` keeps a shown message the page lacks: one it could not
 * have had yet. That is a message still being sent, or one shown since the
 * page was requested (a live message, a send confirmed meanwhile). Anything
 * shown before the request and missing from the page is gone on the server.
 */
const keepsAcrossReplace = (
	shownWhenRequested: readonly ChatMessage[] | undefined,
) => {
	const before = new Set(shownWhenRequested?.map(({ id }) => id));
	return (message: ChatMessage) =>
		isPending(message) ||
		(shownWhenRequested !== undefined && !before.has(message.id));
};

/**
 * A page of history. `replace` drops what was shown, keeping messages being
 * sent and, given `shownWhenRequested` (`state.messages` when the page was
 * requested), those shown since: live ones that arrived while it loaded.
 * Otherwise the page is merged in. `hasOlder` says whether there is more
 * before it.
 */
export function applyHistoryPage(
	state: ThreadTimelineState,
	page: readonly ChatMessage[],
	{
		replace = false,
		hasOlder,
		shownWhenRequested,
	}: {
		replace?: boolean;
		hasOlder?: boolean;
		/** `state.messages` when the page was requested; with `replace` */
		shownWhenRequested?: readonly ChatMessage[];
	} = {},
): ThreadTimelineState {
	const own = page.filter(({ threadId }) => threadId === state.threadId);
	const keepsShown = keepsAcrossReplace(shownWhenRequested);
	const kept = replace
		? state.messages.filter(
				(message) =>
					keepsShown(message) || own.some(({ id }) => id === message.id),
			)
		: state.messages;
	const base = setMessages(
		state,
		placeBelowHistory({
			messages: kept,
			page: own,
		}),
	);
	const next = upsertMessages({
		state: base,
		incoming: own,
	});
	return hasOlder === undefined || hasOlder === next.hasOlder
		? next
		: {
				...next,
				hasOlder,
			};
}

/** One socket event; events for other threads return the state unchanged. */
export function applySocketEvent(
	state: ThreadTimelineState,
	event: TimelineSocketEvent,
): ThreadTimelineState {
	if (event.payload.threadId !== state.threadId) return state;
	switch (event.name) {
		case ChatsSocketMessage.ThreadMessage:
			return upsertMessages({
				state,
				incoming: [
					toChatMessage(event.payload, {
						threadId: state.threadId,
					}),
				],
				source: 'socket',
			});
		case ChatsSocketMessage.MessageEdited:
			return applyEdit(state, event.payload);
		case ChatsSocketMessage.MessageDeleted:
			return applyDeletion(state, event.payload);
		case ChatsSocketMessage.MessageReaction:
			return updateMessage(state, event.payload.messageId, (message) => ({
				...message,
				// the event is the whole bar after the change
				reactions: event.payload.reactions.map(
					({ emoji, count, reactedByMe, reactorIds }) =>
						omitUndefined<ChatMessageReaction>({
							emoji,
							count,
							reactedByMe,
							reactorIds,
						}),
				),
			}));
		case ChatsSocketMessage.MessageStatus: {
			const { status, member, upToSeq, messageId, error } = event.payload;
			if (status === 'failed') {
				// the newest member's reason replaces an earlier one
				return messageId
					? markFailed({
							state,
							messageId,
							failure: toMessageFailure(error),
						})
					: state;
			}
			return setReadState(
				state,
				member.id,
				status === 'read'
					? {
							readUpToSeq: upToSeq,
							deliveredUpToSeq: upToSeq,
						}
					: {
							deliveredUpToSeq: upToSeq,
						},
			);
		}
		case ChatsSocketMessage.InteractiveCallback: {
			const { messageId, reactedBy } = event.payload;
			return setInteractiveAnswer(
				state,
				messageId,
				toInteractiveAnswer(event.payload, reactedBy),
			);
		}
		default:
			return state;
	}
}

/** One thread's entry from `fetchUpdates`; another thread's returns the state unchanged. */
export function applyUpdates(
	state: ThreadTimelineState,
	changes: UpdatesThreadChanges,
): ThreadTimelineState {
	if (changes.threadId !== state.threadId) return state;
	let next = upsertMessages({
		state,
		incoming: changes.messages.map((message) =>
			toChatMessage(message, {
				threadId: state.threadId,
			}),
		),
	});
	for (const deleted of changes.deletedMessages ?? []) {
		if (deleted.id) {
			next = applyDeletion(next, {
				id: deleted.id,
				deletedAt: toNumber(deleted.deletedAt),
				replacedBy: deleted.replacedBy,
			});
		}
	}
	for (const id of changes.deletedMessageIds ?? []) {
		next = applyDeletion(next, {
			id,
		});
	}
	return applyReadStates(next, changes.readStates ?? []);
}

/**
 * Members' read positions as REST reports them: on a thread
 * (`IThread.readStates`, from `fetchThreads` / `fetchThread`) or in
 * `fetchUpdates`. Positions only move forward, so older ones change nothing.
 */
export function applyReadStates(
	state: ThreadTimelineState,
	readStates: readonly ThreadReadStateModel[],
): ThreadTimelineState {
	let next = state;
	for (const readState of readStates) {
		const memberId = readState.memberId ?? readState.member?.id;
		if (memberId) {
			next = setReadState(next, memberId, {
				readUpToSeq: toNumber(readState.readUpToSeq),
				deliveredUpToSeq: toNumber(readState.deliveredUpToSeq),
			});
		}
	}
	return next;
}

/** The caller's own action, from its response (or its start, for `send`). */
export function applyActionResult(
	state: ThreadTimelineState,
	result: TimelineActionResult,
): ThreadTimelineState {
	switch (result.action) {
		case TimelineAction.Edit:
			return applyEdit(state, {
				id: result.messageId,
				body: result.body,
				editedAt: toNumber(result.response.editedAt),
				version: result.response.version,
			});
		case TimelineAction.Delete:
			return result.response.deletedIds?.includes(result.messageId)
				? applyDeletion(state, {
						id: result.messageId,
						deletedAt: toNumber(result.response.deletedAt),
					})
				: state;
		case TimelineAction.React: {
			const { action, emoji = '' } = result.response;
			if (action === 'UNCHANGED') return state;
			return updateMessage(state, result.messageId, (message) => ({
				...message,
				reactions: adjustOwnReaction(
					message.reactions,
					action === 'REMOVED' ? '' : emoji,
				),
			}));
		}
		case TimelineAction.AnswerInteractive: {
			const { buttonCode } = result.response;
			return buttonCode
				? setInteractiveAnswer(
						state,
						result.messageId,
						toInteractiveAnswer({
							...result.response,
							buttonCode,
						}),
					)
				: state;
		}
		case TimelineAction.Send:
			return upsertMessages({
				state,
				incoming: [
					{
						...result.message,
						status: 'sending',
						failure: undefined,
					},
				],
			});
		case TimelineAction.Uploaded: {
			const pending = findPending(state, result.sendId);
			return pending
				? updateMessage(state, pending.id, (message) =>
						withFileIds({
							message,
							files: result.files,
						}),
					)
				: state;
		}
		case TimelineAction.Sent: {
			// the socket's copy may have arrived first: then the unsent one goes
			if (state.messages.some(({ id }) => id === result.messageId)) {
				// a REST copy has no sendId: it takes the send's, by which failed ones are placed
				const next = updateMessage(
					removePending(state, result.sendId),
					result.messageId,
					(message) =>
						message.sendId
							? message
							: {
									...message,
									sendId: result.sendId,
								},
				);
				return setMessages(next, orderMessages(next.messages));
			}
			const pending = findPending(state, result.sendId);
			return pending
				? updateMessage(state, pending.id, (message) => ({
						...message,
						id: result.messageId,
						status: 'sent',
						failure: undefined,
					}))
				: state;
		}
		case TimelineAction.SendFailed: {
			const pending = findPending(state, result.sendId);
			return pending
				? markFailed({
						state,
						messageId: pending.id,
						failure: result.failure ?? {
							code: ChatMessageFailureCode.SendFailed,
						},
					})
				: state;
		}
		case TimelineAction.SendAborted:
			return removePending(state, result.sendId);
		default:
			return state;
	}
}
