export { createMessage } from './classes/Message.class';
export { MessageAttachmentType } from './enums/MessageAttachmentType.enum';
export {
	createMessagesService,
	type IMessagesService,
} from './messagesService';
export type {
	IMessage,
	MessageDeleteRawResponse,
	MessageEditRawResponse,
	MessageHistorySearchParams,
	MessageHistorySearchResult,
	MessageModel,
	MessageSetReactionParams,
	MessageSetReactionRawResponse,
} from './types/Message.types';
