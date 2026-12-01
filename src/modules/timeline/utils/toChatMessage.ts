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
	ChatMessageReaction,
	ChatMessageType,
} from '../types/ChatMessage.types';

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

/** int64 strings (REST) and numbers (socket) alike; missing or garbage → undefined */
const toNumber = (value: unknown): number | undefined => {
	if (value === undefined || value === null || value === '') return undefined;
	const n = Number(value);
	return Number.isFinite(n) ? n : undefined;
};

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
	type: message.type,
	body: message.body ?? '',
	sender: message.sender,
	createdAt: toNumber(message.createdAt) ?? 0,
	editedAt: toNumber(message.editedAt),
	images: message.images,
	documents: message.documents,
	interactive: message.interactive,
	contact: message.contact,
	location: message.location,
	system: message.system,
	replyTo: message.replyTo && {
		messageId: message.replyTo.messageId,
		senderId: message.replyTo.senderId,
		body: message.replyTo.body,
		isDeleted: message.replyTo.isDeleted,
	},
	forwardOrigin: message.forwardOrigin && {
		kind: message.forwardOrigin.kind,
		senderName: message.forwardOrigin.senderName,
		originalSentAt: toNumber(message.forwardOrigin.originalSentAt),
	},
	metadata: message.metadata,
});

const fromRest = (message: MessageModel, threadId: string): ChatMessage => ({
	id: message.id,
	threadId: message.threadId || threadId,
	seq: toNumber(message.seq),
	type: restMessageTypes[message.type ?? 0] ?? 'unknown',
	body: message.body ?? '',
	sender: toPeer(message.sender),
	createdAt: toNumber(message.createdAt) ?? 0,
	editedAt: toNumber(message.editedAt),
	images: message.images?.map(({ id, fileId, mime, url }) => ({
		id: id ?? fileId,
		mime,
		url,
	})),
	documents: message.documents?.map(
		({ id, fileId, name, mime, size, url }) => ({
			id: id ?? fileId,
			name,
			mime,
			size: toNumber(size),
			url,
		}),
	),
	interactive: message.interactive as Record<string, unknown> | undefined,
	contact: message.contact,
	location: message.location,
	system: message.system && {
		type: message.system.type,
		metadata: message.system.metadata as Record<string, unknown> | undefined,
	},
	replyTo: message.replyTo && {
		messageId: message.replyTo.messageId,
		senderId: message.replyTo.senderId,
		body: message.replyTo.body,
		isDeleted: message.replyTo.isDeleted,
	},
	forwardOrigin: message.forwardOrigin && {
		kind: message.forwardOrigin.kind,
		senderName: message.forwardOrigin.senderName,
		originalSentAt: toNumber(message.forwardOrigin.originalSentAt),
	},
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
});

/** Drops the keys left `undefined`, so equal messages compare equal. */
const compact = (message: ChatMessage): ChatMessage =>
	Object.fromEntries(
		Object.entries(message).filter(([, value]) => value !== undefined),
	) as unknown as ChatMessage;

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
	return compact(
		isSocketMessage(message)
			? fromSocket(message, threadId)
			: fromRest(message as MessageModel, threadId),
	);
}
