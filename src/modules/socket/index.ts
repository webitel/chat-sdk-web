import {
	type ChatsSocketAckTarget,
	type ChatsSocketUnsubscribe,
	createChatsSocketClient,
	type IChatsSocketClient,
} from './classes/ChatsSocketClient';
import { ChatsSocketConnectionStatus } from './enums/ChatsSocketConnectionStatus.enum';
import { ChatsSocketMessage } from './enums/ChatsSocketMessage.enum';
import type {
	ChatsSocketClientEventPayloadMap,
	ISocketMessage,
	ISocketThread,
	SocketInteractiveCallbackEventPayload,
	SocketMemberAddedEventPayload,
	SocketMemberLeftEventPayload,
	SocketMessageDeletedEventPayload,
	SocketMessageEditedEventPayload,
	SocketMessageReactionAggregate,
	SocketMessageReactionEventPayload,
	SocketMessageStatusEventPayload,
	SocketResyncEventPayload,
	SocketThreadTagsChangedEventPayload,
	SocketThreadVariable,
	SocketTypingEventPayload,
	SocketVariablesEventPayload,
} from './types/ChatsSocketClientEventsPayload.types';
import type { ChatsSocketClientOptions } from './types/ChatsSocketClientOptions.types';
import type {
	ChatsSocketConnection,
	ChatsSocketReconnectedPayload,
} from './types/ChatsSocketConnectionState.types';
import type { SocketContactModel } from './types/models/SocketContactModel.types';
import type {
	SocketMessageModel,
	SocketMessageType,
} from './types/models/SocketMessageModel.types';
import type {
	SocketPeerModel,
	SocketPeerRole,
} from './types/models/SocketPeerModel.types';
import type { SocketThreadModel } from './types/models/SocketThreadModel.types';

export {
	type ChatsSocketAckTarget,
	type ChatsSocketClientEventPayloadMap,
	type ChatsSocketClientOptions,
	type ChatsSocketConnection,
	ChatsSocketConnectionStatus,
	ChatsSocketMessage,
	type ChatsSocketReconnectedPayload,
	type ChatsSocketUnsubscribe,
	createChatsSocketClient,
	type IChatsSocketClient,
	type ISocketMessage,
	type ISocketThread,
	type SocketContactModel,
	type SocketInteractiveCallbackEventPayload,
	type SocketMemberAddedEventPayload,
	type SocketMemberLeftEventPayload,
	type SocketMessageDeletedEventPayload,
	type SocketMessageEditedEventPayload,
	type SocketMessageModel,
	type SocketMessageReactionAggregate,
	type SocketMessageReactionEventPayload,
	type SocketMessageStatusEventPayload,
	type SocketMessageType,
	type SocketPeerModel,
	type SocketPeerRole,
	type SocketResyncEventPayload,
	type SocketThreadModel,
	type SocketThreadTagsChangedEventPayload,
	type SocketThreadVariable,
	type SocketTypingEventPayload,
	type SocketVariablesEventPayload,
};
