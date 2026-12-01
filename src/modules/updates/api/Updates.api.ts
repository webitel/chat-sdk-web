import { applyTransform } from '@webitel/api-services/api/transformers';

import type { ServiceConfig } from '../../configs';
import { snakeToCamelKeys } from '../../shared/utils/keysOnlyTransforms';
import type { UpdatesRawResponse } from '../types/Updates.types';

interface IUpdatesApiService {
	getUpdates: (cursor?: string) => Promise<UpdatesRawResponse>;
}

export const getUpdatesService = ({
	axiosInstance,
}: ServiceConfig): IUpdatesApiService => ({
	/**
	 * `POST /v1/updates`: what changed across the caller's threads since
	 * `cursor`. Variables and message metadata are user data: copied as sent.
	 */
	getUpdates: async (cursor) => {
		const response = await axiosInstance.post('/v1/updates', {
			cursor,
		});
		return applyTransform(response.data, [
			snakeToCamelKeys({
				stopPaths: [
					'threads.dialog.variables',
					'threads.messages.metadata',
					'threads.top_message.metadata',
				],
			}),
		]);
	},
});
