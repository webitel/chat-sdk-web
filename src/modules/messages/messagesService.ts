import type { ServiceConfig } from '../configs';
import type {
	MessageDeleteResponse,
	MessageEditParams,
	MessageEditResponse,
	MessageForwardRequest,
	MessageForwardResponse,
	MessageHistorySearchParams,
	MessageHistorySearchResult,
	MessageInteractiveCallbackParams,
	MessageInteractiveCallbackResponse,
	MessageReadParams,
	MessageRevision,
	MessageSearchParams,
	MessageSendContactRequest,
	MessageSendDocumentParams,
	MessageSendDocumentRawResponse,
	MessageSendImageParams,
	MessageSendImageRawResponse,
	MessageSendInteractiveRequest,
	MessageSendInternalNoteRequest,
	MessageSendLocationRequest,
	MessageSendRawResponse,
	MessageSendTextParams,
	MessageSendTextRawResponse,
	MessageSendTypingParams,
	MessageSetReactionParams,
	MessageSetReactionResponse,
} from './types/Message.types';
import { deleteMessages } from './utils/deleteMessages';
import { editMessage } from './utils/editMessage';
import { fetchLeftThreadMessageHistory } from './utils/fetchLeftThreadMessageHistory';
import { fetchMessageHistory } from './utils/fetchMessageHistory';
import { fetchMessageRevisions } from './utils/fetchMessageRevisions';
import { forwardMessages } from './utils/forwardMessages';
import { markRead } from './utils/markRead';
import { searchMessages } from './utils/searchMessages';
import { sendContactMessage } from './utils/sendContactMessage';
import { sendDocumentMessage } from './utils/sendDocumentMessage';
import { sendImageMessage } from './utils/sendImageMessage';
import { sendInteractiveCallback } from './utils/sendInteractiveCallback';
import { sendInteractiveMessage } from './utils/sendInteractiveMessage';
import { sendInternalNote } from './utils/sendInternalNote';
import { sendLocationMessage } from './utils/sendLocationMessage';
import { sendTextMessage } from './utils/sendTextMessage';
import { sendTyping } from './utils/sendTyping';
import { setReaction } from './utils/setReaction';

export interface IMessagesService {
	fetchMessageHistory: (
		threadId: string,
		params?: MessageHistorySearchParams,
	) => Promise<MessageHistorySearchResult>;
	fetchLeftThreadMessageHistory: (
		threadId: string,
		params?: MessageHistorySearchParams,
	) => Promise<MessageHistorySearchResult>;
	sendTextMessage: (
		params: MessageSendTextParams,
	) => Promise<MessageSendTextRawResponse>;
	sendDocumentMessage: (
		params: MessageSendDocumentParams,
	) => Promise<MessageSendDocumentRawResponse>;
	sendImageMessage: (
		params: MessageSendImageParams,
	) => Promise<MessageSendImageRawResponse>;
	editMessage: (
		messageId: string,
		params: MessageEditParams,
	) => Promise<MessageEditResponse>;
	deleteMessages: (messageIds: string[]) => Promise<MessageDeleteResponse>;
	setReaction: (
		messageId: string,
		params: MessageSetReactionParams,
	) => Promise<MessageSetReactionResponse>;
	markRead: (threadId: string, params: MessageReadParams) => Promise<void>;
	sendTyping: (
		threadId: string,
		params?: MessageSendTypingParams,
	) => Promise<void>;
	sendInteractiveCallback: (
		messageId: string,
		params: MessageInteractiveCallbackParams,
	) => Promise<MessageInteractiveCallbackResponse>;
	sendContactMessage: (
		params: MessageSendContactRequest,
	) => Promise<MessageSendRawResponse>;
	sendLocationMessage: (
		params: MessageSendLocationRequest,
	) => Promise<MessageSendRawResponse>;
	sendInteractiveMessage: (
		params: MessageSendInteractiveRequest,
	) => Promise<MessageSendRawResponse>;
	sendInternalNote: (
		params: MessageSendInternalNoteRequest,
	) => Promise<MessageSendRawResponse>;
	forwardMessages: (
		params: MessageForwardRequest,
	) => Promise<MessageForwardResponse>;
	/** Full-text search: one thread with `threadId`, else every thread of the caller. */
	searchMessages: (
		params?: MessageSearchParams,
	) => Promise<MessageHistorySearchResult>;
	fetchMessageRevisions: (messageId: string) => Promise<MessageRevision[]>;
}

export function createMessagesService(config: ServiceConfig): IMessagesService {
	return {
		fetchMessageHistory: (
			threadId: string,
			params?: MessageHistorySearchParams,
		) => fetchMessageHistory(config, threadId, params),
		fetchLeftThreadMessageHistory: (
			threadId: string,
			params?: MessageHistorySearchParams,
		) => fetchLeftThreadMessageHistory(config, threadId, params),
		sendTextMessage: (params: MessageSendTextParams) =>
			sendTextMessage(config, params),
		sendDocumentMessage: (params: MessageSendDocumentParams) =>
			sendDocumentMessage(config, params),
		sendImageMessage: (params: MessageSendImageParams) =>
			sendImageMessage(config, params),
		editMessage: (messageId: string, params: MessageEditParams) =>
			editMessage(config, messageId, params),
		deleteMessages: (messageIds: string[]) =>
			deleteMessages(config, messageIds),
		setReaction: (messageId: string, params: MessageSetReactionParams) =>
			setReaction(config, messageId, params),
		markRead: (threadId: string, params: MessageReadParams) =>
			markRead(config, threadId, params),
		sendTyping: (threadId: string, params?: MessageSendTypingParams) =>
			sendTyping(config, threadId, params),
		sendInteractiveCallback: (
			messageId: string,
			params: MessageInteractiveCallbackParams,
		) => sendInteractiveCallback(config, messageId, params),
		sendContactMessage: (params: MessageSendContactRequest) =>
			sendContactMessage(config, params),
		sendLocationMessage: (params: MessageSendLocationRequest) =>
			sendLocationMessage(config, params),
		sendInteractiveMessage: (params: MessageSendInteractiveRequest) =>
			sendInteractiveMessage(config, params),
		sendInternalNote: (params: MessageSendInternalNoteRequest) =>
			sendInternalNote(config, params),
		forwardMessages: (params: MessageForwardRequest) =>
			forwardMessages(config, params),
		searchMessages: (params?: MessageSearchParams) =>
			searchMessages(config, params),
		fetchMessageRevisions: (messageId: string) =>
			fetchMessageRevisions(config, messageId),
	};
}
