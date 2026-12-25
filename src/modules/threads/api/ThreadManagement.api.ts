import { applyTransform } from '@webitel/api-services/api/transformers';

import type { ServiceConfig } from '../../configs';
import { encodePathSegment } from '../../shared/utils/encodePathSegment';
import {
	camelToSnakeKeys,
	snakeToCamelKeys,
} from '../../shared/utils/keysOnlyTransforms';
import type {
	ThreadCountersParams,
	ThreadCountersResult,
	ThreadCreateParams,
	ThreadCreateRawResponse,
	ThreadSetCrmContactResponse,
	ThreadUnreadSummary,
} from '../types/ThreadManagement.types';

/**
 * Creating threads, the chat panel's counters, the CRM contact of a thread,
 * and handing a thread between its bot and the operator.
 * @see webitel-im-api-gateway-v1-threadmanagement
 */
interface IThreadManagementApiService {
	createThread: (
		params: ThreadCreateParams,
	) => Promise<ThreadCreateRawResponse>;
	getCounters: (params?: ThreadCountersParams) => Promise<ThreadCountersResult>;
	getUnreadSummary: () => Promise<ThreadUnreadSummary>;
	setCrmContact: (
		threadId: string,
		crmContactId: string,
	) => Promise<ThreadSetCrmContactResponse>;
	takeOverFromBot: (threadId: string) => Promise<void>;
	handBackToBot: (threadId: string) => Promise<void>;
}

const toCamel = (data: unknown) =>
	applyTransform(data, [
		snakeToCamelKeys({
			stopPaths: [
				'thread.variables',
			],
		}),
	]);

export const getThreadManagementService = ({
	axiosInstance,
}: ServiceConfig): IThreadManagementApiService => ({
	/** `POST /v1/threads`: a direct thread with `direct.member` */
	createThread: async (params) => {
		const response = await axiosInstance.post(
			'/v1/threads',
			applyTransform(params, [
				camelToSnakeKeys(),
			]),
		);
		return toCamel(response.data);
	},

	/** `GET /v1/threads/counters`: totals per chat panel tab */
	getCounters: async (params = {}) => {
		const response = await axiosInstance.get('/v1/threads/counters', {
			params: applyTransform(params, [
				camelToSnakeKeys(),
			]),
		});
		return toCamel(response.data);
	},

	/** `GET /v1/threads/unread`: unread chats and messages of the caller */
	getUnreadSummary: async () => {
		const response = await axiosInstance.get('/v1/threads/unread');
		return toCamel(response.data);
	},

	/** `PUT /v1/threads/{threadId}/crm_contact`; `''` clears it */
	setCrmContact: async (threadId, crmContactId) => {
		const response = await axiosInstance.put(
			`/v1/threads/${encodePathSegment(threadId)}/crm_contact`,
			{
				crm_contact_id: crmContactId,
			},
		);
		return toCamel(response.data);
	},

	/** `POST /v1/threads/{threadId}/bot/takeover`: the operator takes over */
	takeOverFromBot: async (threadId) => {
		await axiosInstance.post(
			`/v1/threads/${encodePathSegment(threadId)}/bot/takeover`,
			{},
		);
	},

	/** `POST /v1/threads/{threadId}/bot/handback`: the operator stays a member */
	handBackToBot: async (threadId) => {
		await axiosInstance.post(
			`/v1/threads/${encodePathSegment(threadId)}/bot/handback`,
			{},
		);
	},
});
