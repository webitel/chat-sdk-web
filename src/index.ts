export {
	type AccountModel, // current auth / user payload from GET /v1/auth/token
	createAccountService,
} from './modules/account';

export {
	// service configs
	createServiceConfig,
	// socket configs
	createSocketConfig,
	type ServiceConfig,
	type ServiceConfigInputSchema,
	type SocketConfig,
	type SocketConfigInputSchema,
} from './modules/configs';

export {
	type ContactModel, // Contact backend response type
	type ContactSearchParams,
	type ContactSearchResult,
	createContactsService, // fetch + instantiate contacts
	type IContact, // Contact class
} from './modules/contacts';

export {
	// type MessageSendTextParams,
	createMessagesService, // fetch + instantiate messages (service wrapper)
	type IMessage, // Message class
	MessageAttachmentType, // enum for message attachment kinds
	type MessageDeleteRawResponse,
	type MessageEditRawResponse,
	type MessageHistorySearchParams,
	type MessageHistorySearchResult,
	type MessageModel, // Message backend response type
	type MessageSetReactionParams,
	type MessageSetReactionRawResponse,
} from './modules/messages';
export {
	type ChatsSocketClientOptions,
	ChatsSocketConnectionStatus,
	ChatsSocketMessage, // enum for socket message types
	type ChatsSocketReconnectedPayload, // payload of onReconnected
	createChatsSocketClient,
	type SocketMemberAddedEventPayload,
	type SocketMemberLeftEventPayload,
	type SocketThreadTagsChangedEventPayload,
	// type SocketMessageModel,
	// type SocketThreadModel,
	// type SocketContactModel,
} from './modules/socket';
export {
	createLeftThread, // builds an ILeftThread from a raw thread
	createThreadsService, // fetch + instantiate threads (service wrapper)
	type ILeftThread, // read-only thread the agent has left
	type IThread, // Thread class
	type IThreadMember, // ThreadMember class
	type LeftThreadSearchParams, // query of the left threads list
	type LeftThreadSearchResult, // page of left threads
	type ThreadAddMemberParams,
	type ThreadFlushVariablesParams,
	type ThreadMarkReadParams,
	type ThreadMemberModel,
	ThreadMemberRole, // enum for thread member roles
	type ThreadModel, // Thread backend response type
	type ThreadRemoveMemberParams,
	type ThreadSearchParams,
	type ThreadSearchResult,
	type ThreadSearchVariablesParams,
	type ThreadSearchVariablesResponse,
	type ThreadSendTypingParams,
	type ThreadSetVariablesParams,
	ThreadTag, // enum for tags the backend gives meaning to (snoozed)
	type ThreadTransferParams,
	type ThreadVariablesModel,
	type ThreadVariablesResponse,
} from './modules/threads';
export {
	createUpdatesService, // POST /v1/updates: what changed since a cursor
	type IUpdatesService,
	type UpdatesFetchParams,
	type UpdatesRawResponse,
} from './modules/updates';

// custom-elements:

// export {
// 	defaultChatUiElements,
// 	registerChatUiCustomElements,
// 	WtChatAvatarElement,
// 	type WtChatAvatarProps,
// 	WtChatMessageBubbleElement,
// 	type WtChatMessageBubbleProps,
// } from './modules/ui';
