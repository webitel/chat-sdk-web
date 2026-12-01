import type { ServiceConfig } from '../configs';
import type {
	MessageDeleteRawResponse,
	MessageEditRawResponse,
	MessageHistorySearchParams,
	MessageHistorySearchResult,
	MessageSendDocumentParams,
	MessageSendDocumentRawResponse,
	MessageSendImageParams,
	MessageSendTextParams,
	MessageSendTextRawResponse,
	MessageSetReactionParams,
	MessageSetReactionRawResponse,
} from './types/Message.types';
import { deleteMessages } from './utils/deleteMessages';
import { editMessage } from './utils/editMessage';
import { fetchLeftThreadMessageHistory } from './utils/fetchLeftThreadMessageHistory';
import { fetchMessageHistory } from './utils/fetchMessageHistory';
import { sendDocumentMessage } from './utils/sendDocumentMessage';
import { sendTextMessage } from './utils/sendTextMessage';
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
	) => Promise<MessageSendDocumentRawResponse>;
	editMessage: (
		messageId: string,
		body: string,
	) => Promise<MessageEditRawResponse>;
	deleteMessages: (
		messageIds: readonly string[],
	) => Promise<MessageDeleteRawResponse>;
	setReaction: (
		messageId: string,
		params: MessageSetReactionParams,
	) => Promise<MessageSetReactionRawResponse>;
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
			sendDocumentMessage(config, params),
		editMessage: (messageId: string, body: string) =>
			editMessage(config, messageId, body),
		deleteMessages: (messageIds: readonly string[]) =>
			deleteMessages(config, messageIds),
		setReaction: (messageId: string, params: MessageSetReactionParams) =>
			setReaction(config, messageId, params),
	};
}
