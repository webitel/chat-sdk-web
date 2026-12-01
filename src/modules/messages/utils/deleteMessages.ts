import type { ServiceConfig } from '../../configs';
import { getMessagesService } from '../api/Messages.api';
import type { MessageDeleteRawResponse } from '../types/Message.types';

const deleteMessages = async (
	config: ServiceConfig,
	messageIds: readonly string[],
): Promise<MessageDeleteRawResponse> => {
	return getMessagesService(config).deleteMessages(messageIds);
};

export { deleteMessages };
