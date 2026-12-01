import type { ServiceConfig } from '../configs';
import type {
	MessageDeleteResponse,
	MessageEditParams,
	MessageEditResponse,
	MessageHistorySearchParams,
	MessageHistorySearchResult,
	MessageInteractiveCallbackParams,
	MessageInteractiveCallbackResponse,
	MessageReadParams,
	MessageSendDocumentParams,
	MessageSendDocumentRawResponse,
	MessageSendImageParams,
	MessageSendImageRawResponse,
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
import { markRead } from './utils/markRead';
import { sendDocumentMessage } from './utils/sendDocumentMessage';
import { sendImageMessage } from './utils/sendImageMessage';
import { sendInteractiveCallback } from './utils/sendInteractiveCallback';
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
	};
}
