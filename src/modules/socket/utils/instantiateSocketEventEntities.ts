import type { ServiceConfig } from '../../configs';

import { createMessage } from '../../messages/classes/Message.class';
import type { MessageModel } from '../../messages/types/Message.types';
import { createThread } from '../../threads/classes/Thread.class';
import type { IThread, ThreadModel } from '../../threads/types/Thread.types';
import { ChatsSocketMessage } from '../enums/ChatsSocketMessage.enum';
import type { ISocketMessage } from '../types/ChatsSocketClientEventsPayload.types';
import type { SocketMessageModel } from '../types/models/SocketMessageModel.types';

export function instantiateSocketEventEntities(
	args:
		| {
				name: typeof ChatsSocketMessage.ThreadMessage;
				payload: SocketMessageModel;
		  }
		| {
				name: typeof ChatsSocketMessage.ThreadCreated;
				payload: ThreadModel;
		  },
	{
		serviceConfig,
	}: {
		serviceConfig: ServiceConfig;
	},
): ISocketMessage | IThread {
	if (args.name === ChatsSocketMessage.ThreadMessage) {
		// Message copies whatever fields it is given; only its type is REST
		return createMessage(args.payload as unknown as MessageModel, {
			serviceConfig,
		}) as unknown as ISocketMessage;
	}
	return createThread(args.payload, {
		serviceConfig,
	});
}
