import { applyTransform } from '@webitel/api-services/api/transformers';

import type { ServiceConfig } from '../../configs';
import { encodePathSegment } from '../../shared/utils/encodePathSegment';
import {
	camelToSnakeKeys,
	snakeToCamelKeys,
	userDataKeys,
} from '../../shared/utils/keysOnlyTransforms';
import type {
	ThreadModel,
	ThreadSearchParams,
	ThreadSearchRawResult,
} from '../types/Thread.types';

interface IThreadsApiService {
	getThreadsList: (
		params?: ThreadSearchParams,
	) => Promise<ThreadSearchRawResult>;
	getThread: (threadId: string) => Promise<ThreadModel>;
}

export const getThreadsService = ({
	axiosInstance,
}: ServiceConfig): IThreadsApiService => ({
	getThreadsList: async ({
		cursorId,
		cursorValue,
		...params
	}: ThreadSearchParams = {}): Promise<ThreadSearchRawResult> => {
		// keys only: tag names and ids are sent as given; `fields` names
		// response fields, written in camelCase like the rest of the SDK
		const transformedParams = applyTransform(params, [
			camelToSnakeKeys({
				convertArrayValues: [
					'fields',
				],
			}),
		]);

		const response = await axiosInstance.get('/v1/threads', {
			params: {
				...(transformedParams as Record<string, unknown>),
				// nested proto fields: the gateway reads them as dotted names
				'cursor.id': cursorId,
				'cursor.value': cursorValue,
			},
		});
		return applyTransform(response.data, [
			snakeToCamelKeys({
				skipKeys: userDataKeys,
			}),
		]);
	},

	getThread: async (threadId: string): Promise<ThreadModel> => {
		const response = await axiosInstance.get(
			`/v1/threads/${encodePathSegment(threadId)}`,
		);
		return applyTransform(response.data, [
			snakeToCamelKeys({
				skipKeys: userDataKeys,
			}),
		]);
	},
});
