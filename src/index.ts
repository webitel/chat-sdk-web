export {
	type AccountModel, // current auth / user payload from GET /v1/auth/token
	type AccountTokenOptions, // issueToken: extra headers, e.g. X-Webitel-Device
	type AccountTokenParams, // issueToken: clientId + identity, or a refreshToken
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
	createMessagesService, // fetch + instantiate messages (service wrapper)
	type IMessage, // Message class
	type IMessageSender, // what IThread and IContact share for sending
	MessageAttachmentType, // enum for message attachment kinds
	type MessageDeleteResponse,
	type MessageEditParams,
	type MessageEditResponse,
	type MessageForwardRequest,
	type MessageForwardResponse,
	type MessageHistorySearchParams,
	type MessageHistorySearchResult,
	type MessageInteractiveCallbackParams,
	type MessageInteractiveCallbackResponse,
	type MessageModel, // Message backend response type
	type MessagePeer,
	type MessageReadParams,
	type MessageReadTarget,
	type MessageRevision,
	MessageRevisionAction, // enum: MESSAGE_REVISION_ACTION_CREATED / _EDITED / _DELETED
	type MessageSearchParams,
	type MessageSendAttachments, // sendMessage's attachments, tagged by type
	type MessageSendContactParams,
	type MessageSendDocumentParams, // messagesService.sendDocumentMessage: to, files, caption
	type MessageSendDocumentRawResponse,
	type MessageSendFiles, // files to upload, or already uploaded ones by reference
	type MessageSendImageParams, // messagesService.sendImageMessage: same as documents
	type MessageSendImageRawResponse,
	type MessageSendInteractiveParams,
	type MessageSendInternalNoteParams,
	type MessageSendLocationParams,
	type MessageSendOptions, // { sendId? } of sendMessage and the other sends
	type MessageSendParams, // sendMessage: body and attachments
	type MessageSendRawResponse,
	type MessageSendResponse,
	type MessageSendTextParams, // messagesService.sendTextMessage: to, body
	type MessageSendTextRawResponse,
	type MessageSendTypingParams,
	type MessageSetReactionParams,
	type MessageSetReactionResponse,
	MessageUploadError, // a send with files failed while uploading them; `cause` is the upload's error
	type MessageUploadedFile, // a file already in storage, sent by its id
	type MessageUploadOptions, // onProgress / signal for sends with files
	type MessageUploadProgress, // { loaded, total } bytes of a send's files
} from './modules/messages';
export {
	type ChatsSocketAckTarget, // what socket.ack() confirms
	type ChatsSocketClientEventPayloadMap, // payload of each ChatsSocketMessage
	type ChatsSocketClientOptions,
	type ChatsSocketConnection, // getConnection(): status, signed in, reconnecting, next retry
	ChatsSocketConnectionStatus,
	ChatsSocketMessage, // enum for socket message types
	type ChatsSocketReconnectedPayload, // payload of onReconnected
	type ChatsSocketUnsubscribe, // returned by onMessage / onState / onReconnected / onConnectionChange
	createChatsSocketClient,
	type IChatsSocketClient, // what createChatsSocketClient returns
	type ISocketMessage, // ThreadMessage payload: the message as the socket sends it
	type ISocketThread, // ThreadCreated payload: the thread as the socket sends it
	type SocketContactModel, // contact inside a SocketPeerModel
	type SocketInteractiveCallbackEventPayload,
	type SocketMemberAddedEventPayload,
	type SocketMemberLeftEventPayload,
	type SocketMessageDeletedEventPayload,
	type SocketMessageEditedEventPayload,
	type SocketMessageReactionAggregate,
	type SocketMessageReactionEventPayload,
	type SocketMessageStatusEventPayload,
	type SocketMessageType,
	type SocketPeerModel, // sender / editor / member / typer in socket events
	type SocketPeerRole,
	type SocketResyncEventPayload,
	type SocketThreadModel, // ISocketThread's fields: what ThreadCreated carries
	type SocketThreadTagsChangedEventPayload,
	type SocketThreadVariable,
	type SocketTypingEventPayload,
	type SocketVariablesEventPayload,
	// type SocketMessageModel,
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
	type ThreadCountersParams,
	type ThreadCountersResult,
	type ThreadCreateParams,
	type ThreadFlushVariablesParams,
	type ThreadGivePreviewParams,
	type ThreadGivePreviewResponse,
	type ThreadMemberModel,
	type ThreadMemberPermissions,
	type ThreadMemberPermissionsUpdate,
	ThreadMemberRole, // enum for thread member roles
	type ThreadModel, // Thread backend response type
	type ThreadPreviewModel,
	type ThreadRemoveFromPreviewParams,
	type ThreadRemoveMemberParams,
	type ThreadSearchParams,
	type ThreadSearchResult,
	type ThreadSearchVariablesParams,
	type ThreadSearchVariablesResponse,
	type ThreadSetCrmContactResponse,
	type ThreadSetVariablesParams,
	ThreadTag, // enum for tags the backend gives meaning to (snoozed)
	type ThreadTagModel,
	type ThreadTagSearchParams,
	type ThreadTagSearchResult,
	type ThreadTransferParams,
	type ThreadUnreadSummary,
	type ThreadUpgradePreviewParams,
	type ThreadVariablesModel,
	type ThreadVariablesResponse,
} from './modules/threads';

export {
	// pure timeline updates (ADR 6): state in, new state out
	applyActionResult,
	applyHistoryPage,
	applyReadStates, // members' read positions from a thread or fetchUpdates
	applySocketEvent,
	applyUpdates,
	type ChatDeliveryMember,
	type ChatMemberChange, // who joined or left, from a membership system message
	type ChatMessage, // one message shape for history and socket messages (ADR 6)
	type ChatMessageDocument,
	type ChatMessageFailure, // why a message is `failed`: { code, message? }
	ChatMessageFailureCode, // enum: FileTooLarge ('file_too_large') / … / SendFailed
	type ChatMessageImage,
	type ChatMessageInteractive, // buttons / list reply of an interactive message
	type ChatMessageInteractiveAnswer, // the pressed button of an interactive message
	type ChatMessageReaction,
	type ChatMessageStatus,
	type ChatMessageType,
	type ChatNamedContact,
	type ChatNamedMember,
	type ChatOwnerMember,
	type ChatSideMember,
	type ChatSystemMember,
	ChatSystemMessageType, // system.type of membership messages: member_added, …
	CONTACT_CENTRE_CONTACT_TYPE, // contact.type of a Webitel user (unconfirmed by BE, WS-218)
	canRetryMessage, // whether timeline.retry accepts a message: failed, of a type the timeline sends
	compareByLastMessage, // thread previews' default order: newest message first
	createThreadPreviews, // each thread's members, channel, queue, newest message and unread count, for a thread list
	createThreadTimeline, // one thread's messages kept up to date (ADR 6)
	createThreadTyping, // who is typing in a thread, and a throttled notifyTyping
	createTimelineState,
	createTypingTracker, // who is typing in every thread, for a thread list
	getMessageAuthor, // system / self / bot / member: who a bubble is from
	getMessageDelivery, // mine? sending / sent / delivered / read, and by whom
	type IThreadPreviews,
	type IThreadTimeline,
	type IThreadTyping,
	type ITypingTracker,
	isContactCentreMember, // an operator or a bot, not a client (workspace rule, ADR 11)
	isInternalThread, // every member speaks for the contact centre (workspace rule, ADR 11)
	type MessageAuthor,
	type MessageDelivery,
	type MessageDeliveryOptions, // rule: 'any-member' (default) | 'every-client' (ADR 11)
	type MessageDeliveryStatus,
	type MessageOwnerContext,
	THREAD_PREVIEW_FIELDS, // fetchThreads fields for previews.seed
	type ThreadMemberReadState,
	type ThreadPreview,
	type ThreadPreviewsOptions,
	type ThreadPreviewsSnapshot,
	type ThreadPreviewsSort,
	type ThreadTimelineOptions,
	type ThreadTimelineSelf,
	type ThreadTimelineSnapshot,
	type ThreadTimelineState,
	type ThreadTypingMember,
	type ThreadTypingOptions,
	type ThreadTypingSnapshot,
	TimelineAction, // names of applyActionResult's actions
	type TimelineActionResult,
	type TimelineSocketEvent,
	type TypingTrackerOptions,
	type TypingTrackerSnapshot,
	toChatMessage,
	toMemberChange, // the membership change a system message records
	toMessageOwner, // { selfMemberId, members } → owner context matched by contact too
	toReadStates, // a thread's read positions by member id, without a timeline
} from './modules/timeline';

export {
	createUpdatesService, // catch-up: what changed since a cursor
	type IUpdatesService,
	type UpdatesResult,
	type UpdatesThreadChanges,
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
