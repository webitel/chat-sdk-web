import type { ServiceConfigurable } from '../../configs';
import type { IMessage } from '../../messages/types/Message.types';
import type { IThread } from '../../threads/types/Thread.types';
import type { ChatsSocketMessage } from '../enums/ChatsSocketMessage.enum';
import type { SocketMessageModel } from './models/SocketMessageModel.types';

/**
 * A `ThreadMessage` from the socket: the message as the server pushes it
 * (Unix ms numbers, a string `type`, peers) with the `Message` methods.
 *
 * REST counterpart: `IMessage` (history), built on
 * `WebitelImApiGatewayV1HistoryMessage`; see `SocketMessageModel` for how the
 * two differ.
 * REST ↔ socket sync requested: https://webitel.atlassian.net/browse/WMSG-529
 */
export interface ISocketMessage
	extends SocketMessageModel,
		ServiceConfigurable,
		Pick<IMessage, 'markRead'> {}

export type SocketMemberAddedEventPayload = {
	threadId: string;
	contactId: string;
	metadata: {
		threadId: string;
		newMemberContactId: string;
		newMemberId: string;
		newMemberRole: number;
	};
};

export type SocketMemberLeftEventPayload = {
	threadId: string;
	contactId: string;
	metadata: {
		threadId: string;
		removedMemberContactId: string;
		removedMemberId: string;
	};
};

/**
 * The caller's own tags on a thread changed: their snooze, or the backend
 * clearing it. Sent to the tag owner only.
 */
export type SocketThreadTagsChangedEventPayload = {
	threadId: string;
	/** every tag the caller now has on the thread; replaces what you hold */
	tags: string[];
	/** the caller's `GET /v1/updates` cursor after this change */
	updatesCursor: string;
};

/** Emitted payloads: message/thread socket events are upgraded to SDK entities. */
export type ChatsSocketClientEventPayloadMap = {
	[ChatsSocketMessage.ThreadMessage]: ISocketMessage;
	[ChatsSocketMessage.ThreadCreated]: IThread;
	[ChatsSocketMessage.Connected]: {
		ok: boolean;
		connectionId: string;
		serverVersion: string;
	};
	[ChatsSocketMessage.Disconnected]: {
		code: number;
		reason: string;
		status: string;
	};
	[ChatsSocketMessage.Error]: {
		code: number;
		message: string;
		details: Record<string, unknown>;
	};
	[ChatsSocketMessage.MemberAdded]: SocketMemberAddedEventPayload;
	[ChatsSocketMessage.MemberLeft]: SocketMemberLeftEventPayload;
	[ChatsSocketMessage.ThreadTagsChanged]: SocketThreadTagsChangedEventPayload;
	[ChatsSocketMessage.Ack]: {
		id: string;
		status: string;
	};
	[ChatsSocketMessage.Ping]: {
		timestamp: number;
	};
};
