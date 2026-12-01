import type { ServiceConfig } from '../../configs';
import { getMessageKindsService } from '../api/MessageKinds.api';
import type {
	MessageSendInteractiveRequest,
	MessageSendRawResponse,
} from '../types/Message.types';

/** `POST /v1/messages/interactive` */
const sendInteractiveMessage = async (
	config: ServiceConfig,
	params: MessageSendInteractiveRequest,
): Promise<MessageSendRawResponse> =>
	getMessageKindsService(config).sendInteractiveMessage(params);

export { sendInteractiveMessage };
