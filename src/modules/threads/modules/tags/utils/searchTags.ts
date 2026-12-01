import type { ServiceConfig } from '../../../../configs';
import { getThreadTagsService } from '../api/ThreadTags.api';
import type {
	ThreadTagSearchParams,
	ThreadTagSearchResult,
} from '../types/ThreadTag.types';

/** Raw `GET /v1/tags` */
const searchTags =
	(config: ServiceConfig) =>
	async (params?: ThreadTagSearchParams): Promise<ThreadTagSearchResult> =>
		getThreadTagsService(config).searchTags(params);

export { searchTags };
