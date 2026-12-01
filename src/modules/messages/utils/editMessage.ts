import type { ServiceConfig } from '../../configs';
import { getMessageActionsService } from '../api/MessageActions.api';
import type {
	MessageEditParams,
	MessageEditResponse,
} from '../types/Message.types';

/** `PATCH /v1/messages/{messageId}` */
const editMessage = async (
	config: ServiceConfig,
	messageId: string,
	params: MessageEditParams,
): Promise<MessageEditResponse> =>
	getMessageActionsService(config).editMessage(messageId, params);

export { editMessage };
