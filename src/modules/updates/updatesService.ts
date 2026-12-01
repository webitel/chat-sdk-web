import type { ServiceConfig } from '../configs';
import type { UpdatesResult } from './types/Updates.types';
import { fetchUpdates } from './utils/fetchUpdates';

export interface IUpdatesService {
	/**
	 * What changed across the caller's threads since `cursor` (omit it on the
	 * first sync). Pass the returned `cursor` to the next call.
	 */
	fetchUpdates: (cursor?: string) => Promise<UpdatesResult>;
}

export function createUpdatesService(config: ServiceConfig): IUpdatesService {
	return {
		fetchUpdates: (cursor?: string) => fetchUpdates(config, cursor),
	};
}
