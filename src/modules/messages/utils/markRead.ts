import type { ServiceConfig } from '../../configs';
import { getMessageActionsService } from '../api/MessageActions.api';
import type { MessageReadParams } from '../types/Message.types';

/** `POST /v1/threads/{threadId}/read`: up to `id`, or `upToSeq` when set */
const markRead = async (
	config: ServiceConfig,
	threadId: string,
	params: MessageReadParams,
): Promise<void> => getMessageActionsService(config).markRead(threadId, params);

export { markRead };
