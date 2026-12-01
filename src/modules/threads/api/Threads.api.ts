import {
	applyTransform,
	camelToSnake,
	snakeToCamel,
} from '@webitel/api-services/api/transformers';

import type { ServiceConfig } from '../../configs';
import type {
	ThreadMarkReadParams,
	ThreadModel,
	ThreadSearchParams,
	ThreadSearchRawResult,
	ThreadSendTypingParams,
} from '../types/Thread.types';

interface IThreadsApiService {
	getThreadsList: (
		params?: ThreadSearchParams,
	) => Promise<ThreadSearchRawResult>;
	getThread: (threadId: string) => Promise<ThreadModel>;
	markRead: (threadId: string, params: ThreadMarkReadParams) => Promise<void>;
	sendTyping: (
		threadId: string,
		params?: ThreadSendTypingParams,
	) => Promise<void>;
}

export const getThreadsService = ({
	axiosInstance,
}: ServiceConfig): IThreadsApiService => ({
	getThreadsList: async (
		params: ThreadSearchParams = {},
	): Promise<ThreadSearchRawResult> => {
		const transformedParams = applyTransform(params, [
			camelToSnake(),
		]);

		const response = await axiosInstance.get('/v1/threads', {
			params: transformedParams,
		});
		return applyTransform(response.data, [
			snakeToCamel([
				'variables',
			]),
		]);
	},

	getThread: async (threadId: string): Promise<ThreadModel> => {
		const response = await axiosInstance.get(`/v1/threads/${threadId}`);
		return applyTransform(response.data, [
			snakeToCamel([
				'variables',
			]),
		]);
	},

	/**
	 * `POST /v1/threads/{threadId}/read`: read up to `upToSeq` (inclusive).
	 * The read horizon only moves forward.
	 */
	markRead: async (
		threadId: string,
		params: ThreadMarkReadParams,
	): Promise<void> => {
		const transformedParams = applyTransform(params, [
			camelToSnake(),
		]);

		await axiosInstance.post(`/v1/threads/${threadId}/read`, transformedParams);
	},

	/** `POST /v1/threads/{threadId}/typing`: real-time only, never stored */
	sendTyping: async (
		threadId: string,
		params: ThreadSendTypingParams = {},
	): Promise<void> => {
		const transformedParams = applyTransform(params, [
			camelToSnake(),
		]);

		await axiosInstance.post(
			`/v1/threads/${threadId}/typing`,
			transformedParams,
		);
	},
});
