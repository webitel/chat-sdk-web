import type { WebitelImApiGatewayV1Interactive } from '@webitel/api-services/gen/models';

import type { SocketMessageType } from '../../socket/types/models/SocketMessageModel.types';
import type { SocketPeerModel } from '../../socket/types/models/SocketPeerModel.types';
import type { ChatMessageFailureCode } from '../enums/ChatMessageFailureCode.enum';

/** The socket's message types, plus `unknown` for a REST code the SDK does not map. */
export type ChatMessageType = SocketMessageType | 'unknown';

/**
 * `sending` until the server confirms a message this client sent; `failed`
 * when the send was rejected, or when the server could not deliver the
 * message to a member. Other messages have none.
 */
export type ChatMessageStatus = 'sending' | 'sent' | 'failed';

/** The reason of a `failed` message (ADR 12). */
export interface ChatMessageFailure {
	/** what a UI picks its text by */
	readonly code: ChatMessageFailureCode;
	/** the channel's raw text, for logs/tooltips only */
	readonly message?: string;
}

export interface ChatMessageImage {
	/** the storage file id */
	readonly id?: string;
	readonly name?: string;
	readonly mime?: string;
	/**
	 * where the file loads from; a `blob:` object URL while this client sends
	 * it, revoked by the timeline once the server's copy replaces it (ADR 13)
	 */
	readonly url?: string;
	/** in pixels; REST history has it, the socket does not send it */
	readonly width?: number;
	/** in pixels; REST history has it, the socket does not send it */
	readonly height?: number;
}

export interface ChatMessageDocument {
	/** the storage file id */
	readonly id?: string;
	readonly name?: string;
	readonly mime?: string;
	/** bytes */
	readonly size?: number;
	/**
	 * where the file loads from; a `blob:` object URL while this client sends
	 * it, revoked by the timeline once the server's copy replaces it (ADR 13)
	 */
	readonly url?: string;
}

/**
 * Buttons, a list reply or CTA of an interactive message: `markup.rows[].buttons[]`
 * (`{ id, label, callback?: { data }, url?, … }`), `listReply`, `placement`,
 * `singleUse`. The gateway's `Interactive`; the socket passes the same payload
 * through, camelCased like the rest of the frame.
 */
export type ChatMessageInteractive = WebitelImApiGatewayV1Interactive;

/** The button pressed on an interactive message. */
export interface ChatMessageInteractiveAnswer {
	readonly buttonCode: string;
	readonly callbackData?: string;
	/** Unix ms */
	readonly reactedAt?: number;
	/** who pressed it; missing when only the caller's own response is known */
	readonly reactedBy?: SocketPeerModel;
}

/** One emoji on a message's reaction bar. */
export interface ChatMessageReaction {
	readonly emoji: string;
	readonly count: number;
	readonly reactedByMe: boolean;
	readonly reactorIds?: readonly string[];
}

/**
 * One message as an app renders it, whether it came from history (REST,
 * `IMessage`) or from the socket (`ISocketMessage`): the shapes of the two
 * wires are made the same (ADR 6). Times and `seq` are numbers (Unix ms),
 * `type` is a string, `sender` is a peer.
 *
 * Read-only data: no methods. Act on it through a timeline or the services.
 */
export interface ChatMessage {
	readonly id: string;
	readonly threadId: string;
	/**
	 * Set on a history message of an earlier thread merged into this one (a
	 * guest's chat joined to the customer's on login): that thread, where the
	 * message's `seq` counts. Such a message can't be edited, deleted, reacted
	 * to or answered.
	 */
	readonly originThreadId?: string;
	/** the client's echo token, when it sent this message */
	readonly sendId?: string;
	/**
	 * position in its thread, which read and delivery positions count by; not
	 * the order shown (that is `id`). Missing only on a message still `sending`
	 */
	readonly seq?: number;
	readonly type: ChatMessageType;
	readonly body: string;
	readonly sender?: SocketPeerModel;
	/** Unix ms */
	readonly createdAt: number;
	/** Unix ms; set only once the message was edited */
	readonly editedAt?: number;
	/** edit version: an edit with a lower one is older */
	readonly version?: number;
	readonly images?: readonly ChatMessageImage[];
	readonly documents?: readonly ChatMessageDocument[];
	/** buttons / lists / CTA */
	readonly interactive?: ChatMessageInteractive;
	/** the button pressed on this interactive message, once one was */
	readonly interactiveAnswer?: ChatMessageInteractiveAnswer;
	readonly contact?: {
		readonly name?: string;
		readonly phone?: string;
		readonly email?: string;
	};
	readonly location?: {
		readonly latitude?: number;
		readonly longitude?: number;
		readonly name?: string;
		readonly address?: string;
	};
	readonly system?: {
		readonly type?: string;
		readonly metadata?: Readonly<Record<string, unknown>>;
	};
	/** a snapshot of the quoted message, taken when the reply was sent */
	readonly replyTo?: {
		readonly messageId?: string;
		readonly senderId?: string;
		/** the quoted message's sender, with `contact.name` */
		readonly sender?: SocketPeerModel;
		readonly type?: ChatMessageType;
		/** at most 256 chars */
		readonly body?: string;
		/** Unix ms */
		readonly createdAt?: number;
		/** set when the quoted message carried a file */
		readonly attachmentKind?: string;
		readonly attachmentName?: string;
		readonly isDeleted?: boolean;
	};
	readonly forwardOrigin?: {
		readonly kind?: string;
		readonly senderName?: string;
		/** Unix ms */
		readonly originalSentAt?: number;
	};
	/** the sender's own key/value data, as sent */
	readonly metadata?: Readonly<Record<string, unknown>>;
	readonly reactions?: readonly ChatMessageReaction[];
	/** kept as a tombstone; a message replaced by its retry is removed instead */
	readonly deleted?: boolean;
	/** Unix ms */
	readonly deletedAt?: number;
	readonly status?: ChatMessageStatus;
	/** why the message failed; set only together with `status: 'failed'` */
	readonly failure?: ChatMessageFailure;
	/**
	 * The newest `seq` shown when a message without its own one failed: it
	 * stays below that message, newer ones go below it. Set by the timeline.
	 */
	readonly failedAfterSeq?: number;
}
