import type { ServiceConfig } from '../../configs';
import { getMessageActionsService } from '../api/MessageActions.api';
import type {
	MessageInteractiveCallbackParams,
	MessageInteractiveCallbackResponse,
} from '../types/Message.types';

/** `POST /v1/messages/interactive/{messageId}/callback` */
const sendInteractiveCallback = async (
	config: ServiceConfig,
	messageId: string,
	params: MessageInteractiveCallbackParams,
): Promise<MessageInteractiveCallbackResponse> =>
	getMessageActionsService(config).sendInteractiveCallback(messageId, params);

export { sendInteractiveCallback };
