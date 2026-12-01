import type { ServiceConfig } from '../../configs';
import { getUpdatesService } from '../api/Updates.api';
import type {
	UpdatesFetchParams,
	UpdatesRawResponse,
} from '../types/Updates.types';

const fetchUpdates = async (
	config: ServiceConfig,
	params?: UpdatesFetchParams,
): Promise<UpdatesRawResponse> => getUpdatesService(config).getUpdates(params);

export { fetchUpdates };
