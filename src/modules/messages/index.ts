export { WebitelImApiGatewayV1MessageRevisionAction as MessageRevisionAction } from '@webitel/api-services/gen/models';
export { createMessage } from './classes/Message.class';
export { MessageAttachmentType } from './enums/MessageAttachmentType.enum';
export {
	createMessagesService,
	type IMessagesService,
} from './messagesService';
export type {
	IMessage,
	IMessageSender,
	MessageDeleteResponse,
	MessageEditParams,
	MessageEditResponse,
	MessageForwardRequest,
	MessageForwardResponse,
	MessageHistorySearchParams,
	MessageHistorySearchResult,
	MessageInteractiveCallbackParams,
	MessageInteractiveCallbackResponse,
	MessageModel,
	MessagePeer,
	MessageReadParams,
	MessageReadTarget,
	MessageRevision,
	MessageSearchParams,
	MessageSendContactParams,
	MessageSendFiles,
	MessageSendInteractiveParams,
	MessageSendInternalNoteParams,
	MessageSendLocationParams,
	MessageSendOptions,
	MessageSendParams,
	MessageSendRawResponse,
	MessageSendResponse,
	MessageSendTypingParams,
	MessageSetReactionParams,
	MessageSetReactionResponse,
	MessageUploadedFile,
} from './types/Message.types';
