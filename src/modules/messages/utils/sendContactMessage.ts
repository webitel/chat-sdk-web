import type { ServiceConfig } from '../../configs';
import { getMessageKindsService } from '../api/MessageKinds.api';
import type {
	MessageSendContactRequest,
	MessageSendRawResponse,
} from '../types/Message.types';

/** `POST /v1/messages/contact` */
const sendContactMessage = async (
	config: ServiceConfig,
	params: MessageSendContactRequest,
): Promise<MessageSendRawResponse> =>
	getMessageKindsService(config).sendContactMessage(params);

export { sendContactMessage };
