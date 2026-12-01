import {
	applyTransform,
	camelToSnake,
	snakeToCamel,
} from '@webitel/api-services/api/transformers';

import type { ServiceConfig } from '../../configs';
import type {
	UpdatesFetchParams,
	UpdatesRawResponse,
} from '../types/Updates.types';

/**
 * `POST /v1/updates`: what changed across the caller's threads since `cursor`,
 * as a diff per thread.
 */
export const getUpdatesService = ({ axiosInstance }: ServiceConfig) => ({
	getUpdates: async (
		params: UpdatesFetchParams = {},
	): Promise<UpdatesRawResponse> => {
		const transformedParams = applyTransform(params, [
			camelToSnake(),
		]);

		const response = await axiosInstance.post('/v1/updates', transformedParams);
		return applyTransform(response.data, [
			snakeToCamel([
				'variables',
			]),
		]);
	},
});
