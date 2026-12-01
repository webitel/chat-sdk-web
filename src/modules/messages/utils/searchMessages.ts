import type { ServiceConfig } from '../../configs';
import { getMessageSearchService } from '../api/MessageSearch.api';
import type {
	MessageHistorySearchResult,
	MessageModel,
	MessageSearchParams,
} from '../types/Message.types';
import { instantiateMessages } from './fetchMessageHistory';

/** `GET /v1/messages/search`, hits as `IMessage` */
const searchMessages = async (
	config: ServiceConfig,
	params?: MessageSearchParams,
): Promise<MessageHistorySearchResult> => {
	const rawResponse =
		await getMessageSearchService(config).searchMessages(params);
	return {
		...rawResponse,
		items: instantiateMessages((rawResponse.items as MessageModel[]) ?? [], {
			serviceConfig: config,
		}),
	};
};

export { searchMessages };
