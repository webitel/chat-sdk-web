import type { ServiceConfig } from '../../../../configs';
import { getThreadTagsService } from '../api/ThreadTags.api';

/** Raw `DELETE /v1/threads/{threadId}/tags/{tag}` */
const removeTag =
	(config: ServiceConfig) =>
	async (threadId: string, tag: string): Promise<void> =>
		getThreadTagsService(config).removeTag(threadId, tag);

export { removeTag };
