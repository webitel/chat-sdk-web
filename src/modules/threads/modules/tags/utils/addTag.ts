import type { ServiceConfig } from '../../../../configs';
import { getThreadTagsService } from '../api/ThreadTags.api';
import type { ThreadTagModel } from '../types/ThreadTag.types';

/** Raw `POST /v1/threads/{threadId}/tags` */
const addTag =
	(config: ServiceConfig) =>
	async (threadId: string, tag: string): Promise<ThreadTagModel> =>
		getThreadTagsService(config).addTag(threadId, tag);

export { addTag };
