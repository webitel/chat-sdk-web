import type { ServiceConfig } from '../../configs';
import { getMessageSearchService } from '../api/MessageSearch.api';
import type { MessageRevision } from '../types/Message.types';

/** `GET /v1/messages/{messageId}/revisions`, oldest first; `[]` when never changed */
const fetchMessageRevisions = async (
	config: ServiceConfig,
	messageId: string,
): Promise<MessageRevision[]> => {
	const { items } =
		await getMessageSearchService(config).getRevisions(messageId);
	return items ?? [];
};

export { fetchMessageRevisions };
