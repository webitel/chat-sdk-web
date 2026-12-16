import type {
	WebitelImApiGatewayV1DeleteMessagesResponse as MessageDeleteResponse,
	WebitelImApiGatewayV1MessageEditMessageBody as MessageEditParams,
	WebitelImApiGatewayV1EditMessageResponse as MessageEditResponse,
	WebitelImApiGatewayV1ForwardMessagesRequest as MessageForwardRequest,
	WebitelImApiGatewayV1ForwardMessagesResponse as MessageForwardResponse,
	MessageHistorySearchThreadMessagesHistoryParams as MessageHistorySearchParams,
	WebitelImApiGatewayV1SearchMessageHistoryResponse as MessageHistorySearchRawResponse,
	WebitelImApiGatewayV1MessageSendInteractiveCallbackBody as MessageInteractiveCallbackParams,
	WebitelImApiGatewayV1InteractiveCallbackResponse as MessageInteractiveCallbackResponse,
	WebitelImApiGatewayV1Peer as MessagePeer,
	WebitelImApiGatewayV1HistoryMessage as MessageRawModel,
	WebitelImApiGatewayV1MessageReadBody as MessageReadParams,
	WebitelImApiGatewayV1MessageRevision as MessageRevision,
	WebitelImApiGatewayV1GetMessageRevisionsResponse as MessageRevisionsRawResponse,
	MessageHistorySearchMessagesParams as MessageSearchParams,
	WebitelImApiGatewayV1SendContactRequest as MessageSendContactRawRequest,
	WebitelImApiGatewayV1SendDocumentResponse as MessageSendDocumentRawResponse,
	WebitelImApiGatewayV1SendDocumentRequest as MessageSendDocumentRequest,
	WebitelImApiGatewayV1SendInteractiveMessageRequest as MessageSendInteractiveRawRequest,
	WebitelImApiGatewayV1SendInternalNoteRequest as MessageSendInternalNoteRawRequest,
	WebitelImApiGatewayV1SendLocationRequest as MessageSendLocationRawRequest,
	WebitelImApiGatewayV1SendMessageResponse as MessageSendRawResponse,
	WebitelImApiGatewayV1SendTextRequest as MessageSendTextParams,
	WebitelImApiGatewayV1SendTextResponse as MessageSendTextRawResponse,
	WebitelImApiGatewayV1MessageSendTypingBody as MessageSendTypingParams,
	WebitelImApiGatewayV1MessageSetReactionBody as MessageSetReactionParams,
	WebitelImApiGatewayV1SetReactionResponse as MessageSetReactionResponse,
	WebitelImApiGatewayV1DocumentInput as MessageUploadedFile,
} from '@webitel/api-services/gen/models';

import type { ServiceConfigurable } from '../../configs';
import type { MessageAttachmentType } from '../enums/MessageAttachmentType.enum';

type MessageModel = MessageRawModel & {
	id: NonNullable<MessageRawModel['id']>;
};

/**
 * One element from storage upload `POST …/upload` response
 */
interface MessageStorageUploadedFile {
	id: number;
	name: string;
	size: number;
	mime: string;
	/** Signed download path / URL */
	shared: string;
}

/** One file as the IM media endpoint (`mediaUrl`) answers its upload. */
interface MessageMediaUploadedFile {
	fileId: string;
	name: string;
	mimeType: string;
	size: number;
}

/** How far the files of a send are uploaded, in bytes, all files together. */
interface MessageUploadProgress {
	loaded: number;
	total: number;
}

/** Upload options of a send with files; ignored by sends without them. */
interface MessageUploadOptions {
	/** Called as the files go out. */
	onProgress?: (progress: MessageUploadProgress) => void;
	/**
	 * Called by a send (`sendMessage`, `sendDocument`, `sendImage`, the
	 * timeline's `send` / `retry`) once its files are in storage, before the
	 * message goes out, with their storage ids in the order given: what a send
	 * `uploaded` (by reference) repeats them with. Not called for files sent
	 * by reference, nor by the bare `uploadFiles` / `uploadMediaFiles`, which
	 * return the files themselves. One that throws is logged; the send goes on.
	 */
	onUploaded?: (files: readonly MessageUploadedFile[]) => void;
	/** Aborts the upload, and the send if it has not gone out yet. */
	signal?: AbortSignal;
}

/**
 * Represents chat-web-sdk message interface: `MessageModel` + Message methods
 * @extends MessageModel
 */
interface IMessage extends MessageModel, ServiceConfigurable {
	/** Replaces the message's `body`; must not be empty. */
	edit: (body: string) => Promise<MessageEditResponse>;
	/** Deletes the message; only the caller's own, in an active chat. */
	delete: () => Promise<MessageDeleteResponse>;
	/**
	 * Sets the caller's reaction; `''` clears it, the same emoji again is a
	 * no-op. `sendId` comes back on the reaction event.
	 */
	react: (
		emoji: string,
		options?: Pick<MessageSetReactionParams, 'sendId'>,
	) => Promise<MessageSetReactionResponse>;
	/** Marks its thread read up to this message (inclusive). */
	markRead: () => Promise<void>;
	/**
	 * Reports a press on one of this interactive message's buttons; the other
	 * members receive `InteractiveCallback`.
	 */
	sendInteractiveCallback: (
		params: MessageInteractiveCallbackParams,
	) => Promise<MessageInteractiveCallbackResponse>;
	/**
	 * Forwards a copy into a direct chat with `to`, stamped with this message's
	 * author. Best-effort: a message the caller cannot forward is in `skipped`.
	 */
	forward: (
		to: MessagePeer,
		options?: MessageSendOptions & Pick<MessageForwardRequest, 'sendAs'>,
	) => Promise<MessageForwardResponse>;
	/**
	 * The message's edit and delete history, oldest first (`version` 1 is the
	 * original); `[]` when it never changed.
	 */
	fetchRevisions: () => Promise<MessageRevision[]>;
}

/**
 * API response with `messages` replaced by instantiated SDK `Message` classes.
 */
type MessageHistorySearchResult = Omit<
	MessageHistorySearchRawResponse,
	'items'
> & {
	items: IMessage[];
};

/**
 * Tagged union describing a single attachment payload attached to a message.
 *
 * A message carries **at most one** attachment kind alongside its optional
 * text `body`. The union is intentionally open-ended so future kinds
 * (location, interactive, sticker, …) can be added without reshaping
 * `sendMessage` call-sites.
 */
type MessageSendAttachments = {
	type:
		| typeof MessageAttachmentType.Documents
		| typeof MessageAttachmentType.Images;
} & MessageSendFiles;

/**
 * Files to upload, or files already in storage sent by reference (no upload):
 * `{ id }` is the storage file id, as `ChatMessage` documents and images carry
 * it: from a message the server stored, or from a send's `onUploaded`, e.g.
 * the failed message `timeline.retry` resends.
 */
type MessageSendFiles =
	| {
			files: File | readonly File[];
			uploaded?: never;
	  }
	| {
			uploaded: readonly MessageUploadedFile[];
			files?: never;
	  };

/**
 * `sendDocument` message wrapper method params.
 * Wraps both uploading files to storage and sending document message.
 *
 * `body` is an optional caption attached to the document message
 * (sent as the request's `body`).
 */
type MessageSendDocumentParams = Omit<MessageSendDocumentRequest, 'documents'> &
	Pick<Required<MessageSendDocumentRequest>, 'to'> &
	MessageSendFiles &
	MessageUploadOptions & {
		body?: string;
	};

/**
 * `sendImage` message wrapper method params. The gateway has no image endpoint
 * any more, so images go out as a document message: same params.
 */
type MessageSendImageParams = MessageSendDocumentParams;

type MessageSendImageRawResponse = MessageSendDocumentRawResponse;

/**
 * Unified `sendMessage` params shared by every peer type (threads,
 * contacts, …).
 *
 * A message carries an optional text `body` and at most one `attachments`
 * payload (tagged by `type`). Text-only messages omit `attachments`.
 */
interface MessageSendParams {
	body?: string;
	attachments?: MessageSendAttachments;
	/** the message this one replies to */
	replyToMessageId?: string;
	/**
	 * A message of the caller's that failed to reach a recipient, which this
	 * send retries: the server removes it and announces it deleted with
	 * `replacedBy` set to the new message.
	 */
	retryOf?: string;
}

/**
 * Transport-level options for `sendMessage` that are independent of the
 * message payload itself.
 */
interface MessageSendOptions extends MessageUploadOptions {
	sendId?: string;
}

/**
 * Union of every possible raw response returned by `sendMessage`,
 * depending on which concrete send-* endpoint was dispatched.
 */
type MessageSendResponse =
	| MessageSendTextRawResponse
	| MessageSendDocumentRawResponse;

/** Read up to a message, or up to a per-thread seq: one of the two. */
type MessageReadTarget =
	| {
			id: string;
			upToSeq?: never;
	  }
	| {
			upToSeq: string;
			id?: never;
	  };
/** A request whose target is required, as the gateway rejects one without. */
type WithPeer<
	Request extends {
		to?: MessagePeer;
	},
> = Omit<Request, 'to'> & {
	to: MessagePeer;
};

type MessageSendContactRequest = WithPeer<MessageSendContactRawRequest>;
type MessageSendLocationRequest = WithPeer<MessageSendLocationRawRequest>;
type MessageSendInteractiveRequest = WithPeer<MessageSendInteractiveRawRequest>;
type MessageSendInternalNoteRequest =
	WithPeer<MessageSendInternalNoteRawRequest>;

/** Peer method params: the peer is the target, `sendId` goes in the options. */
type MessageSendContactParams = Omit<
	MessageSendContactRawRequest,
	'to' | 'sendId'
>;
type MessageSendLocationParams = Omit<
	MessageSendLocationRawRequest,
	'to' | 'sendId'
>;
type MessageSendInteractiveParams = Omit<
	MessageSendInteractiveRawRequest,
	'to' | 'sendId'
>;
type MessageSendInternalNoteParams = Omit<
	MessageSendInternalNoteRawRequest,
	'to' | 'sendId'
>;

/**
 * Contract implemented by any peer that can be used as the "to" target of
 * a message (currently `IThread` and `IContact`). Keeping a single shape
 * lets call-sites work polymorphically with either peer.
 */
interface IMessageSender {
	sendMessage: (
		params: MessageSendParams,
		options?: MessageSendOptions,
	) => Promise<MessageSendResponse>;
	/** A contact card: `name`, `phoneNumber`, `email`. */
	sendContact: (
		params: MessageSendContactParams,
		options?: MessageSendOptions,
	) => Promise<MessageSendRawResponse>;
	/** A point on the map: `latitude`, `longitude`, optional `name` / `address`. */
	sendLocation: (
		params: MessageSendLocationParams,
		options?: MessageSendOptions,
	) => Promise<MessageSendRawResponse>;
	/** Buttons, lists or CTA in `interactive`, with an optional `body`. */
	sendInteractive: (
		params: MessageSendInteractiveParams,
		options?: MessageSendOptions,
	) => Promise<MessageSendRawResponse>;
}

export type {
	IMessage,
	IMessageSender,
	MessageDeleteResponse,
	MessageEditParams,
	MessageEditResponse,
	MessageForwardRequest,
	MessageForwardResponse,
	MessageHistorySearchParams,
	MessageHistorySearchRawResponse,
	MessageHistorySearchResult,
	MessageInteractiveCallbackParams,
	MessageInteractiveCallbackResponse,
	MessageMediaUploadedFile,
	MessageModel,
	MessagePeer,
	MessageReadParams,
	MessageReadTarget,
	MessageRevision,
	MessageRevisionsRawResponse,
	MessageSearchParams,
	MessageSendAttachments,
	MessageSendContactParams,
	MessageSendContactRequest,
	MessageSendDocumentParams,
	MessageSendDocumentRawResponse,
	MessageSendDocumentRequest,
	MessageSendFiles,
	MessageSendImageParams,
	MessageSendImageRawResponse,
	MessageSendInteractiveParams,
	MessageSendInteractiveRequest,
	MessageSendInternalNoteParams,
	MessageSendInternalNoteRequest,
	MessageSendLocationParams,
	MessageSendLocationRequest,
	MessageSendOptions,
	MessageSendParams,
	MessageSendRawResponse,
	MessageSendResponse,
	MessageSendTextParams,
	MessageSendTextRawResponse,
	MessageSendTypingParams,
	MessageSetReactionParams,
	MessageSetReactionResponse,
	MessageStorageUploadedFile,
	MessageUploadedFile,
	MessageUploadOptions,
	MessageUploadProgress,
};
