import type { ServiceConfig } from '../../configs';
import { getMessageKindsService } from '../api/MessageKinds.api';
import type {
	MessageSendLocationRequest,
	MessageSendRawResponse,
} from '../types/Message.types';

/** `POST /v1/messages/location` */
const sendLocationMessage = async (
	config: ServiceConfig,
	params: MessageSendLocationRequest,
): Promise<MessageSendRawResponse> =>
	getMessageKindsService(config).sendLocationMessage(params);

export { sendLocationMessage };
