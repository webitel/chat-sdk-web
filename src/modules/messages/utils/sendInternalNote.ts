import type { ServiceConfig } from '../../configs';
import { getMessageKindsService } from '../api/MessageKinds.api';
import type {
	MessageSendInternalNoteRequest,
	MessageSendRawResponse,
} from '../types/Message.types';

/** `POST /v1/messages/internal` */
const sendInternalNote = async (
	config: ServiceConfig,
	params: MessageSendInternalNoteRequest,
): Promise<MessageSendRawResponse> =>
	getMessageKindsService(config).sendInternalNote(params);

export { sendInternalNote };
