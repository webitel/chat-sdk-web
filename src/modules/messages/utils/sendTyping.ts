import type { ServiceConfig } from '../../configs';
import { getMessageActionsService } from '../api/MessageActions.api';
import type { MessageSendTypingParams } from '../types/Message.types';

/** `POST /v1/threads/{threadId}/typing` */
const sendTyping = async (
	config: ServiceConfig,
	threadId: string,
	params: MessageSendTypingParams = {},
): Promise<void> =>
	getMessageActionsService(config).sendTyping(threadId, params);

export { sendTyping };
