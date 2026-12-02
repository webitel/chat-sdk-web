import type { MessageSendTextParams } from '../../../messages/types/Message.types';
import type { SocketPeerModel } from './SocketPeerModel.types';

/**
 * REST counterpart: `WebitelImApiGatewayV1HistoryMessage.type`, an `int32` with
 * no enum in the proto. im-thread-service numbers them 1 text, 2 document,
 * 3 image, 4 system, 5 interactive, 6 location, 7 contact (0 unknown).
 *
 * REST ↔ socket sync requested: https://webitel.atlassian.net/browse/WMSG-529
 */
export type SocketMessageType =
	| 'text'
	| 'image'
	| 'document'
	| 'system'
	| 'interactive'
	| 'location'
	| 'contact';

/**
 * REST counterpart: `WebitelImApiGatewayV1HistoryMessage` (`MessageModel`).
 * Differs: `createdAt` / `editedAt` / `seq` are numbers (REST: int64 as
 * strings), `type` is a `SocketMessageType` string (REST: a number), `sender`
 * is a `SocketPeerModel`; the attachment shapes differ as noted on each field.
 * REST ↔ socket sync requested: https://webitel.atlassian.net/browse/WMSG-529
 *
 * @see https://github.com/webitel/im-delivery-service/blob/main/api/asyncapi/asyncapi.yaml `WSMessage`
 */
export interface SocketMessageModel {
	id: string;
	sendId: MessageSendTextParams['sendId']; // "echo" from sendMessage request
	threadId: string;
	sender: SocketPeerModel;
	to?: SocketPeerModel[];
	/** Unix ms */
	createdAt: number;
	/** Unix ms */
	editedAt?: number;
	body: string;
	type: SocketMessageType;
	/** REST: `WebitelImApiGatewayV1Image`, which has `fileId`, `width`, `height`, `createdAt` and no `name` */
	images?: {
		id: string;
		name: string;
		mime: string;
		url: string;
	}[];
	/** REST: `WebitelImApiGatewayV1Document`, whose `size` is a string */
	documents?: {
		id: string;
		name: string;
		mime: string;
		size: number;
		url: string;
	}[];
	/** raw buttons / keyboard payload, passed through as-is; REST: the typed `WebitelImApiGatewayV1Interactive` */
	interactive?: Record<string, unknown>;
	/** contact card shared in the message; REST: `WebitelImApiGatewayV1MessageContact`, same fields */
	contact?: {
		name?: string;
		phone?: string;
		email?: string;
	};
	/** REST: `WebitelImApiGatewayV1MessageLocation`, same fields */
	location?: {
		latitude: number;
		longitude: number;
		address?: string;
		name?: string;
	};
	/** REST: `WebitelImApiGatewayV1System` (`@webitel/api-services` 26.x), which also has `messageId` */
	system?: {
		type: string;
		metadata?: Record<string, unknown>;
	};
	metadata?: Record<string, unknown>;
	/**
	 * compact snapshot of the quoted message; REST: `WebitelImApiGatewayV1ReplyToMessage`
	 * (`@webitel/api-services` 26.x), where `createdAt` is a string and `sender` a `ThreadMember`
	 */
	replyTo?: {
		messageId: string;
		sender?: SocketPeerModel;
		senderId: string;
		type: SocketMessageType;
		/** at most 256 chars */
		body: string;
		createdAt: number;
		attachmentKind?: 'document' | 'image';
		attachmentName?: string;
		attachmentMime?: string;
		attachmentAddress?: string;
		/** the quoted message was deleted after the reply was sent */
		isDeleted?: boolean;
	};
	/** REST: `WebitelImApiGatewayV1ForwardOrigin` (`@webitel/api-services` 26.x), where `originalSentAt` is a string */
	forwardOrigin?: {
		kind:
			| 'FORWARD_ORIGIN_KIND_UNSPECIFIED'
			| 'FORWARD_ORIGIN_KIND_INTERNAL'
			| 'FORWARD_ORIGIN_KIND_EXTERNAL_USER'
			| 'FORWARD_ORIGIN_KIND_EXTERNAL_HIDDEN_USER'
			| 'FORWARD_ORIGIN_KIND_EXTERNAL_CHAT';
		senderId?: string;
		senderName?: string;
		originalSentAt?: number;
		sourceMessageId?: string;
	};
	/** per-thread sequence number */
	seq?: number;
	/** the recipient's `POST /v1/updates` (`fetchUpdates`) cursor after this message */
	updatesCursor?: string;
}
