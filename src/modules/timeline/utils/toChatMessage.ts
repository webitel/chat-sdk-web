import type {
	IMessage,
	MessageModel,
} from '../../messages/types/Message.types';
import type { ISocketMessage } from '../../socket/types/ChatsSocketClientEventsPayload.types';
import type { SocketContactModel } from '../../socket/types/models/SocketContactModel.types';
import type { SocketMessageModel } from '../../socket/types/models/SocketMessageModel.types';
import type {
	SocketPeerModel,
	SocketPeerRole,
} from '../../socket/types/models/SocketPeerModel.types';
import type {
	ChatMessage,
	ChatMessageInteractive,
	ChatMessageInteractiveAnswer,
	ChatMessageReaction,
	ChatMessageType,
} from '../types/ChatMessage.types';
import { omitUndefined } from './omitUndefined';
import { toMessageFailure } from './toMessageFailure';
import { toNumber } from './toNumber';

/**
 * REST `HistoryMessage.type` is an `int32` with no enum in the proto;
 * im-thread-service numbers them like this (ADR 2).
 */
const restMessageTypes: Record<number, ChatMessageType> = {
	1: 'text',
	2: 'document',
	3: 'image',
	4: 'system',
	5: 'interactive',
	6: 'location',
	7: 'contact',
};

const knownTypes = new Set<string>(Object.values(restMessageTypes));

/** `type` when the SDK knows it, from either wire; else `undefined` */
const knownType = (type: string | undefined) =>
	type && knownTypes.has(type) ? (type as ChatMessageType) : undefined;

/**
 * The message's `type`, with a system part deciding a missing or unknown one:
 * a message the server wrote is `system` even when its `type` is not, so
 * `type === 'system'` alone tells a notice apart. A system part counts only
 * with its own `type` set: an empty one says nothing.
 */
const withSystemType = ({
	type,
	system,
}: {
	type: string | undefined;
	system:
		| {
				type?: string;
		  }
		| undefined;
}): ChatMessageType => knownType(type) ?? (system?.type ? 'system' : 'unknown');

type RawMember = MessageModel['sender'];

const toContact = (
	contact: Partial<SocketContactModel> | undefined,
): SocketContactModel => ({
	sub: contact?.sub,
	name: contact?.name,
	username: contact?.username,
	iss: contact?.iss,
	type: contact?.type,
	isBot: contact?.isBot,
});

/** a REST `ThreadMember` as the socket's peer */
const toPeer = (member: RawMember): SocketPeerModel | undefined =>
	member
		? {
				id: member.id ?? '',
				contact: toContact(member.contact),
				role: (member.role ?? 'ROLE_UNSPECIFIED') as SocketPeerRole,
			}
		: undefined;

/** an `editedAt` that is not after creation is not an edit (unset or `0` on the wire) */
const editedAfter = (
	editedAt: unknown,
	createdAt: number,
): number | undefined => {
	const at = toNumber(editedAt);
	return at !== undefined && at > createdAt ? at : undefined;
};

/**
 * REST `editedAt` is the server's last update time, set on every message.
 * `revisionCount` counts edits and the deletion: only a count beyond the
 * deletion means an edit.
 */
const restEditedAt = (message: MessageModel): number | undefined => {
	const revisions = message.revisionCount ?? 0;
	return revisions > (message.deleted ? 1 : 0)
		? toNumber(message.editedAt)
		: undefined;
};

type WireReplyTo = NonNullable<
	SocketMessageModel['replyTo'] | MessageModel['replyTo']
>;

type WireForwardOrigin = NonNullable<
	SocketMessageModel['forwardOrigin'] | MessageModel['forwardOrigin']
>;

/**
 * The quoted message as a reply carries it, from either wire. A snapshot
 * taken when the reply was sent, not a message (no `id`, `seq` or content
 * beyond a preview), so not `toChatMessage`. `sender` comes mapped: each
 * wire has its own peer shape.
 */
const toReplyTo = (
	replyTo: WireReplyTo,
	sender: SocketPeerModel | undefined,
): NonNullable<ChatMessage['replyTo']> => ({
	messageId: replyTo.messageId,
	senderId: replyTo.senderId,
	sender,
	// REST has the quoted kind as a string, the socket's names
	type: replyTo.type ? (knownType(replyTo.type) ?? 'unknown') : undefined,
	body: replyTo.body,
	createdAt: toNumber(replyTo.createdAt),
	attachmentKind: replyTo.attachmentKind,
	attachmentName: replyTo.attachmentName,
	isDeleted: replyTo.isDeleted,
});

const toForwardOrigin = (
	origin: WireForwardOrigin,
): NonNullable<ChatMessage['forwardOrigin']> => ({
	kind: origin.kind,
	senderName: origin.senderName,
	originalSentAt: toNumber(origin.originalSentAt),
});

/**
 * The pressed button of an interactive message, from history's
 * `reactedMetadata`, the `InteractiveCallback` event or the caller's own
 * response. `reactedBy` comes mapped: each source has its own peer shape.
 */
export const toInteractiveAnswer = (
	{
		buttonCode,
		callbackData,
		reactedAt,
	}: {
		buttonCode: string;
		callbackData?: string;
		reactedAt?: unknown;
	},
	reactedBy?: SocketPeerModel,
): ChatMessageInteractiveAnswer => ({
	buttonCode,
	callbackData,
	reactedAt: toNumber(reactedAt),
	reactedBy,
});

const isSocketMessage = (
	message: IMessage | ISocketMessage | SocketMessageModel | MessageModel,
): message is SocketMessageModel => typeof message.type === 'string';

const fromSocket = (
	message: SocketMessageModel,
	threadId: string,
): ChatMessage => ({
	id: message.id,
	threadId: message.threadId || threadId,
	sendId: message.sendId,
	seq: toNumber(message.seq),
	type: withSystemType({
		type: message.type,
		system: message.system,
	}),
	body: message.body ?? '',
	sender: message.sender,
	createdAt: toNumber(message.createdAt) ?? 0,
	editedAt: editedAfter(message.editedAt, toNumber(message.createdAt) ?? 0),
	images: message.images,
	documents: message.documents,
	// passed through raw by the delivery service: the gateway's shape
	interactive: message.interactive as ChatMessageInteractive | undefined,
	contact: message.contact,
	location: message.location,
	system: message.system,
	replyTo:
		message.replyTo && toReplyTo(message.replyTo, message.replyTo.sender),
	forwardOrigin:
		message.forwardOrigin && toForwardOrigin(message.forwardOrigin),
	metadata: message.metadata,
});

/**
 * It did not reach some member: retryable, as after `MessageStatus` `failed`.
 * One reason per member; the first one is shown. A deleted message is not
 * failed: there is nothing left to retry.
 */
const failedOf = (
	message: MessageModel,
): Pick<ChatMessage, 'status' | 'failure'> =>
	message.failures?.length && !message.deleted
		? {
				status: 'failed',
				failure: toMessageFailure(message.failures[0].error),
			}
		: {};

// the earlier thread a message was merged from; the thread's own messages have none
const mergedFrom = (message: MessageModel, threadId: string) =>
	message.originThreadId === (message.threadId || threadId)
		? undefined
		: message.originThreadId;

const fromRest = (message: MessageModel, threadId: string): ChatMessage => ({
	id: message.id,
	threadId: message.threadId || threadId,
	originThreadId: mergedFrom(message, threadId),
	seq: toNumber(message.seq),
	type: withSystemType({
		type: restMessageTypes[message.type ?? 0],
		system: message.system,
	}),
	body: message.body ?? '',
	sender: toPeer(message.sender),
	createdAt: toNumber(message.createdAt) ?? 0,
	editedAt: restEditedAt(message),
	// the storage file id, as the socket sends it and a resend needs it
	// width / height let a client reserve the image's box before it loads
	images: message.images?.map(({ id, fileId, mime, url, width, height }) =>
		omitUndefined({
			id: fileId ?? id,
			mime,
			url,
			width: toNumber(width),
			height: toNumber(height),
		}),
	),
	documents: message.documents?.map(
		({ id, fileId, name, mime, size, url }) => ({
			id: fileId ?? id,
			name,
			mime,
			size: toNumber(size),
			url,
		}),
	),
	interactive: message.interactive,
	interactiveAnswer: message.reactedMetadata?.buttonCode
		? toInteractiveAnswer(
				{
					...message.reactedMetadata,
					buttonCode: message.reactedMetadata.buttonCode,
				},
				toPeer(message.reactedMetadata.reactedBy),
			)
		: undefined,
	contact: message.contact,
	location: message.location,
	system: message.system && {
		type: message.system.type,
		metadata: message.system.metadata as Record<string, unknown> | undefined,
	},
	replyTo:
		message.replyTo &&
		toReplyTo(message.replyTo, toPeer(message.replyTo.sender)),
	forwardOrigin:
		message.forwardOrigin && toForwardOrigin(message.forwardOrigin),
	metadata: message.metadata as Record<string, unknown> | undefined,
	reactions: message.reactions?.map(
		({ emoji = '', count = 0, reactedByMe = false, reactorIds }) =>
			({
				emoji,
				count,
				reactedByMe,
				reactorIds,
			}) satisfies ChatMessageReaction,
	),
	deleted: message.deleted || undefined,
	deletedAt: toNumber(message.deletedAt),
	...failedOf(message),
});

/**
 * A history (`IMessage`) or socket (`ISocketMessage`) message as one
 * `ChatMessage`. `threadId` fills in a message that does not carry its own.
 */
export function toChatMessage(
	message: IMessage | ISocketMessage | SocketMessageModel | MessageModel,
	{
		threadId = '',
	}: {
		threadId?: string;
	} = {},
): ChatMessage {
	// no `undefined` keys: equal messages compare equal (`isEqual` counts keys)
	return omitUndefined(
		isSocketMessage(message)
			? fromSocket(message, threadId)
			: fromRest(message as MessageModel, threadId),
	);
}
