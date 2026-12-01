import type { ServiceConfig } from '../../configs';
import { getMessageActionsService } from '../api/MessageActions.api';
import type { MessageDeleteResponse } from '../types/Message.types';

/** `POST /v1/messages/delete`; best-effort, see `skipped` in the response */
const deleteMessages = async (
	config: ServiceConfig,
	messageIds: string[],
): Promise<MessageDeleteResponse> =>
	getMessageActionsService(config).deleteMessages(messageIds);

export { deleteMessages };
