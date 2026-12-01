import type { ServiceConfig } from '../../configs';
import { getMessagesService } from '../api/Messages.api';
import type { MessageEditRawResponse } from '../types/Message.types';

const editMessage = async (
	config: ServiceConfig,
	messageId: string,
	body: string,
): Promise<MessageEditRawResponse> => {
	return getMessagesService(config).editMessage(messageId, body);
};

export { editMessage };
