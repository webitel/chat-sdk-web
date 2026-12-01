import type { ServiceConfig } from '../../configs';
import { getMessagesService } from '../api/Messages.api';
import type {
	MessageSetReactionParams,
	MessageSetReactionRawResponse,
} from '../types/Message.types';

const setReaction = async (
	config: ServiceConfig,
	messageId: string,
	params: MessageSetReactionParams,
): Promise<MessageSetReactionRawResponse> => {
	return getMessagesService(config).setReaction(messageId, params);
};

export { setReaction };
