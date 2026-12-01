import type { ServiceConfig } from '../../configs';
import type {
	MessageSendImageParams,
	MessageSendImageRawResponse,
} from '../types/Message.types';
import { sendDocumentMessage } from './sendDocumentMessage';

/**
 * `POST /v1/messages/image` is gone from the gateway (webitel/protos 689f1fc5),
 * so images are sent as documents; each keeps its image mime type.
 */
const sendImageMessage = (
	config: ServiceConfig,
	params: MessageSendImageParams,
): Promise<MessageSendImageRawResponse> => sendDocumentMessage(config, params);

export { sendImageMessage };
