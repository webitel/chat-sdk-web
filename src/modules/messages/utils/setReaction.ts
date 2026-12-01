import type { ServiceConfig } from '../../configs';
import { getMessageActionsService } from '../api/MessageActions.api';
import type {
	MessageSetReactionParams,
	MessageSetReactionResponse,
} from '../types/Message.types';

/** `POST /v1/messages/{messageId}/reaction`; `emoji: ''` clears it */
const setReaction = async (
	config: ServiceConfig,
	messageId: string,
	params: MessageSetReactionParams,
): Promise<MessageSetReactionResponse> =>
	getMessageActionsService(config).setReaction(messageId, params);

export { setReaction };
