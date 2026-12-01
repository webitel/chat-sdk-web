import { createChatsSocketClient } from './classes/ChatsSocketClient';
import { ChatsSocketConnectionStatus } from './enums/ChatsSocketConnectionStatus.enum';
import { ChatsSocketMessage } from './enums/ChatsSocketMessage.enum';
import type {
	ISocketMessage,
	SocketMemberAddedEventPayload,
	SocketMemberLeftEventPayload,
	SocketThreadTagsChangedEventPayload,
} from './types/ChatsSocketClientEventsPayload.types';
import type { ChatsSocketClientOptions } from './types/ChatsSocketClientOptions.types';
import type { ChatsSocketReconnectedPayload } from './types/ChatsSocketConnectionState.types';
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
	type ChatsSocketClientOptions,
	ChatsSocketConnectionStatus,
	ChatsSocketMessage,
	type ChatsSocketReconnectedPayload,
	createChatsSocketClient,
	type ISocketMessage,
	type SocketContactModel,
	type SocketMemberAddedEventPayload,
	type SocketMemberLeftEventPayload,
	type SocketMessageModel,
	type SocketMessageType,
	type SocketPeerModel,
	type SocketPeerRole,
	type SocketThreadModel,
	type SocketThreadTagsChangedEventPayload,
};
