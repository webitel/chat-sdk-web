import type { ServiceConfig } from '../../configs';
import { getMessageKindsService } from '../api/MessageKinds.api';
import type {
	MessageForwardRequest,
	MessageForwardResponse,
} from '../types/Message.types';

/** `POST /v1/messages/forward` */
const forwardMessages = async (
	config: ServiceConfig,
	params: MessageForwardRequest,
): Promise<MessageForwardResponse> =>
	getMessageKindsService(config).forwardMessages(params);

export { forwardMessages };
