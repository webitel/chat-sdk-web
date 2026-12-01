import type { ServiceConfig } from '../configs';
import type {
	UpdatesFetchParams,
	UpdatesRawResponse,
} from './types/Updates.types';
import { fetchUpdates } from './utils/fetchUpdates';

export interface IUpdatesService {
	fetchUpdates: (params?: UpdatesFetchParams) => Promise<UpdatesRawResponse>;
}

export function createUpdatesService(config: ServiceConfig): IUpdatesService {
	return {
		fetchUpdates: (params?: UpdatesFetchParams) => fetchUpdates(config, params),
	};
}
