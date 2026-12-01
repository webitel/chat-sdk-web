import type { ServiceConfig } from '../../../../configs';
import { getThreadTagsService } from '../api/ThreadTags.api';

/** Raw `DELETE /v1/tags/{tagId}` */
const removeTagById =
	(config: ServiceConfig) =>
	async (tagId: string): Promise<void> =>
		getThreadTagsService(config).removeTagById(tagId);

export { removeTagById };
