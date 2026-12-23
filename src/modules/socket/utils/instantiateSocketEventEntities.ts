import type { ServiceConfig } from '../../configs';

import { createMessage } from '../../messages/classes/Message.class';
import type { MessageModel } from '../../messages/types/Message.types';
import { createThread } from '../../threads/classes/Thread.class';
import type { ThreadModel } from '../../threads/types/Thread.types';
import { ChatsSocketMessage } from '../enums/ChatsSocketMessage.enum';
import type {
	ISocketMessage,
	ISocketThread,
} from '../types/ChatsSocketClientEventsPayload.types';
import type { SocketMessageModel } from '../types/models/SocketMessageModel.types';
import type { SocketThreadModel } from '../types/models/SocketThreadModel.types';

export function instantiateSocketEventEntities(
	args:
		| {
				name: typeof ChatsSocketMessage.ThreadMessage;
				payload: SocketMessageModel;
		  }
		| {
				name: typeof ChatsSocketMessage.ThreadCreated;
				payload: SocketThreadModel;
		  },
	{
		serviceConfig,
	}: {
		serviceConfig: ServiceConfig;
	},
): ISocketMessage | ISocketThread {
	if (args.name === ChatsSocketMessage.ThreadMessage) {
		// Message copies whatever fields it is given; only its type is REST
		return createMessage(args.payload as unknown as MessageModel, {
			serviceConfig,
		}) as unknown as ISocketMessage;
	}
	// Thread copies the fields too, but would turn members into REST
	// ThreadMembers: the socket's are peers, kept as sent
	const { members, ...rest } = args.payload;
	return Object.assign(
		createThread(rest as unknown as ThreadModel, {
			serviceConfig,
		}),
		{
			members: members ?? [],
		},
	) as unknown as ISocketThread;
}
