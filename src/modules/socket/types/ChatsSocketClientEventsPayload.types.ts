import type { ServiceConfigurable } from '../../configs';
import type { IMessage } from '../../messages/types/Message.types';
import type { IThread, ThreadModel } from '../../threads/types/Thread.types';
import type { ChatsSocketMessage } from '../enums/ChatsSocketMessage.enum';
import type {
	SocketMessageModel,
	SocketMessageType,
} from './models/SocketMessageModel.types';
import type { SocketPeerModel } from './models/SocketPeerModel.types';
import type { SocketThreadModel } from './models/SocketThreadModel.types';

/**
 * A `ThreadCreated` from the socket: the thread as the server pushes it
 * (`createdAt` in Unix ms, `members` as peers, few fields) with the `Thread`
 * methods, which need only its id.
 *
 * REST counterpart: `IThread` (`fetchThreads`, `fetchThread`); see
 * `SocketThreadModel` for how the two differ. Fetch the thread for the rest
 * (`lastMsg`, `unreadCount`, `readStates`, tags…).
 * REST ↔ socket sync requested: https://webitel.atlassian.net/browse/WMSG-529
 */
export interface ISocketThread
	extends SocketThreadModel,
		Omit<IThread, keyof ThreadModel> {}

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
		Pick<
			IMessage,
			| 'edit'
			| 'delete'
			| 'react'
			| 'markRead'
			| 'sendInteractiveCallback'
			| 'forward'
			| 'fetchRevisions'
		> {}

export type SocketMemberAddedEventPayload = {
	threadId: string;
	contactId: string;
	metadata: {
		threadId: string;
		newMemberContactId: string;
		newMemberId: string;
		newMemberRole: number;
	};
	/** the recipient's `POST /v1/updates` (`fetchUpdates`) cursor after this change */
	updatesCursor?: string;
	action?: 'joined';
};

export type SocketMemberLeftEventPayload = {
	threadId: string;
	contactId: string;
	metadata: {
		threadId: string;
		removedMemberContactId: string;
		removedMemberId: string;
	};
	/** the recipient's `POST /v1/updates` (`fetchUpdates`) cursor after this change */
	updatesCursor?: string;
	action?: 'left';
};

/**
 * The caller's own tags on a thread changed: their snooze, or the backend
 * clearing it. Sent to the tag owner only.
 */
export type SocketThreadTagsChangedEventPayload = {
	threadId: string;
	/** every tag the caller now has on the thread; replaces what you hold */
	tags: string[];
	/** the caller's `POST /v1/updates` (`fetchUpdates`) cursor after this change */
	updatesCursor: string;
};

/**
 * Live events for this connection were dropped: catch up with `createUpdatesService().fetchUpdates(cursor)`.
 */
export type SocketResyncEventPayload = {
	/** cursor to resume from; missing means the one you saved */
	cursor?: string;
};

/**
 * Match the message by `id` and replace its content.
 *
 * REST counterpart: the edit fields of `WebitelImApiGatewayV1HistoryMessage`,
 * where `editedAt` is a string and the edit count is `revisionCount` (here
 * `version`); `editedBy` is a `SocketPeerModel` (REST: `ThreadMember`).
 * REST ↔ socket sync requested: https://webitel.atlassian.net/browse/WMSG-529
 */
export type SocketMessageEditedEventPayload = {
	id: string;
	threadId: string;
	editedBy: SocketPeerModel;
	body: string;
	type: SocketMessageType;
	/** ignore an edit older than the one you applied */
	version?: number;
	/** Unix ms */
	createdAt: number;
	/** Unix ms */
	editedAt: number;
	metadata?: Record<string, unknown>;
	/** the recipient's `POST /v1/updates` (`fetchUpdates`) cursor after this change */
	updatesCursor?: string;
};

/**
 * Match the message by `id` and remove it.
 *
 * REST counterpart: `deleted` / `deletedAt` / `deletedBy` of
 * `WebitelImApiGatewayV1HistoryMessage`, where `deletedAt` is a string and
 * `deletedBy` a `ThreadMember`; `replacedBy` has no REST counterpart.
 * REST ↔ socket sync requested: https://webitel.atlassian.net/browse/WMSG-529
 */
export type SocketMessageDeletedEventPayload = {
	id: string;
	threadId: string;
	deletedBy: SocketPeerModel;
	/** Unix ms */
	createdAt: number;
	/** Unix ms */
	deletedAt: number;
	/** the recipient's `POST /v1/updates` (`fetchUpdates`) cursor after this change */
	updatesCursor?: string;
	/**
	 * Set when a failed message was replaced by its retry (this id): drop the
	 * bubble instead of showing a "deleted" tombstone.
	 */
	replacedBy?: string;
};

/**
 * A member's delivery status changed. `delivered` / `read` move the member up
 * to `upToSeq`; `failed` names the single `messageId`.
 *
 * REST counterpart: `WebitelImApiGatewayV1MemberReadState` (`readUpToSeq` /
 * `deliveredUpToSeq` as strings) and `WebitelImApiGatewayV1DeliveryFailure`
 * (`{ error, member }`); `member` there is a `ThreadMember`.
 * REST ↔ socket sync requested: https://webitel.atlassian.net/browse/WMSG-529
 */
export type SocketMessageStatusEventPayload = {
	threadId: string;
	status: 'delivered' | 'read' | 'failed';
	member: SocketPeerModel;
	/** the message that failed; set only with `failed` */
	messageId?: string;
	upToSeq?: number;
	/** the reader's unread count after a `read` */
	unreadCount?: number;
	via?: 'ws' | 'push' | 'provider' | 'bot';
	/** why the message did not reach the member */
	error?: {
		code: string;
		message: string;
	};
	/** Unix ms */
	occurredAt: number;
	/** the recipient's `POST /v1/updates` (`fetchUpdates`) cursor after this change */
	updatesCursor?: string;
};

/** REST counterpart: `WebitelImApiGatewayV1MessageReaction`, same fields. */
export type SocketMessageReactionAggregate = {
	emoji: string;
	count: number;
	/** resolved for the recipient */
	reactedByMe: boolean;
	reactorIds?: string[];
	/** Unix ms, as a string */
	lastReactedAt: string;
};

/**
 * A message's reactions changed. `reactions` is the whole bar after the
 * change: replace what you hold; `[]` means none are left.
 */
export type SocketMessageReactionEventPayload = {
	messageId: string;
	threadId: string;
	reactions: SocketMessageReactionAggregate[];
	/** the recipient's `POST /v1/updates` (`fetchUpdates`) cursor after this change */
	updatesCursor?: string;
};

/** Someone is typing. Ephemeral: never replayed by `POST /v1/updates`. */
export type SocketTypingEventPayload = {
	threadId: string;
	/** hide the indicator after this many ms without a new event */
	timeoutMs: number;
	from: SocketPeerModel;
	previewText?: string;
};

/**
 * A participant pressed an interactive button.
 *
 * REST counterpart: `WebitelImApiGatewayV1InteractiveCallback`
 * (`HistoryMessage.reactedMetadata`), where `reactedAt` is a string, the
 * message is `inReplyTo` and `reactedBy` a `ThreadMember`.
 * REST ↔ socket sync requested: https://webitel.atlassian.net/browse/WMSG-529
 */
export type SocketInteractiveCallbackEventPayload = {
	threadId: string;
	/** the message that carries the pressed button */
	messageId: string;
	buttonCode: string;
	callbackData: string;
	/** Unix ms */
	reactedAt: number;
	reactedBy: SocketPeerModel;
	receiver: SocketPeerModel;
	/** the recipient's `POST /v1/updates` (`fetchUpdates`) cursor after this callback */
	updatesCursor?: string;
};

/**
 * REST counterpart: `WebitelImApiGatewayV1VariableEntry`, where `setBy` is a
 * `Contact`, not an id.
 * REST ↔ socket sync requested: https://webitel.atlassian.net/browse/WMSG-529
 */
export type SocketThreadVariable = {
	value: unknown;
	setBy: string;
	setAt: string;
};

/**
 * Thread variables were set or flushed. The server does not say which thread.
 *
 * REST counterpart: `WebitelImApiGatewayV1ThreadVariables`, which has the
 * `threadId` this event lacks.
 * REST ↔ socket sync requested: https://webitel.atlassian.net/browse/WMSG-529
 */
export type SocketVariablesEventPayload = {
	/** keyed by variable name, as sent (names are not camelCased) */
	variables: Record<string, SocketThreadVariable>;
	action: 'set' | 'flush';
};

/** Emitted payloads: message/thread socket events are upgraded to SDK entities. */
export type ChatsSocketClientEventPayloadMap = {
	[ChatsSocketMessage.ThreadMessage]: ISocketMessage;
	[ChatsSocketMessage.ThreadCreated]: ISocketThread;
	[ChatsSocketMessage.Connected]: {
		ok: boolean;
		connectionId: string;
		serverVersion: string;
		/** the user's `POST /v1/updates` (`fetchUpdates`) cursor now; equal to the saved one means nothing was missed */
		updatesCursor?: string;
	};
	[ChatsSocketMessage.Disconnected]: {
		code: number;
		reason: string;
		/** `UNAUTHORIZED`, `FORBIDDEN`, `TIMEOUT`, `INTERNAL_SERVER_ERROR`, `SHUTDOWN`, `EVICTED` */
		status: string;
	};
	[ChatsSocketMessage.Resync]: SocketResyncEventPayload;
	[ChatsSocketMessage.Error]: {
		code: number;
		message: string;
		details: Record<string, unknown>;
	};
	[ChatsSocketMessage.MessageEdited]: SocketMessageEditedEventPayload;
	[ChatsSocketMessage.MessageDeleted]: SocketMessageDeletedEventPayload;
	[ChatsSocketMessage.MessageStatus]: SocketMessageStatusEventPayload;
	[ChatsSocketMessage.MessageReaction]: SocketMessageReactionEventPayload;
	[ChatsSocketMessage.Typing]: SocketTypingEventPayload;
	[ChatsSocketMessage.MemberAdded]: SocketMemberAddedEventPayload;
	[ChatsSocketMessage.MemberLeft]: SocketMemberLeftEventPayload;
	[ChatsSocketMessage.ThreadTagsChanged]: SocketThreadTagsChangedEventPayload;
	[ChatsSocketMessage.InteractiveCallback]: SocketInteractiveCallbackEventPayload;
	[ChatsSocketMessage.VariableSet]: SocketVariablesEventPayload;
	[ChatsSocketMessage.VariableFlush]: SocketVariablesEventPayload;
	[ChatsSocketMessage.Ack]: {
		id: string;
		status: string;
	};
	[ChatsSocketMessage.Ping]: {
		timestamp: number;
	};
};
