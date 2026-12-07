import { applyTransform } from '@webitel/api-services/api/transformers';

import type { ServiceConfig } from '../../../../configs';
import { encodePathSegment } from '../../../../shared/utils/encodePathSegment';
import {
	camelToSnakeKeys,
	snakeToCamelKeys,
} from '../../../../shared/utils/keysOnlyTransforms';
import type {
	ThreadTagModel,
	ThreadTagSearchParams,
	ThreadTagSearchResult,
} from '../types/ThreadTag.types';

interface IThreadTagsApiService {
	snooze: (threadId: string) => Promise<void>;
	unsnooze: (threadId: string) => Promise<void>;
	addTag: (threadId: string, tag: string) => Promise<ThreadTagModel>;
	removeTag: (threadId: string, tag: string) => Promise<void>;
	removeTagById: (tagId: string) => Promise<void>;
	searchTags: (
		params?: ThreadTagSearchParams,
	) => Promise<ThreadTagSearchResult>;
}

/**
 * Tags are the caller's own; other members do not see them. Snoozing is the
 * `snoozed` tag: the backend clears it when anyone but the caller writes to
 * the thread, or when the caller leaves it.
 */
export const getThreadTagsService = ({
	axiosInstance,
}: ServiceConfig): IThreadTagsApiService => ({
	/** `POST /v1/threads/{threadId}/snooze`; succeeds when already snoozed */
	snooze: async (threadId: string): Promise<void> => {
		await axiosInstance.post(
			`/v1/threads/${encodePathSegment(threadId)}/snooze`,
		);
	},

	/** `DELETE /v1/threads/{threadId}/snooze`; succeeds when not snoozed */
	unsnooze: async (threadId: string): Promise<void> => {
		await axiosInstance.delete(
			`/v1/threads/${encodePathSegment(threadId)}/snooze`,
		);
	},

	/** `POST /v1/threads/{threadId}/tags` */
	addTag: async (threadId, tag) => {
		const response = await axiosInstance.post(
			`/v1/threads/${encodePathSegment(threadId)}/tags`,
			{
				tag,
			},
		);
		return applyTransform(response.data, [
			snakeToCamelKeys(),
		]);
	},

	/** `DELETE /v1/threads/{threadId}/tags/{tag}`; succeeds when the tag is absent */
	removeTag: async (threadId, tag) => {
		await axiosInstance.delete(
			`/v1/threads/${encodePathSegment(threadId)}/tags/${encodePathSegment(tag)}`,
		);
	},

	/** `DELETE /v1/tags/{tagId}`: by the id `addTag` returned */
	removeTagById: async (tagId) => {
		await axiosInstance.delete(`/v1/tags/${encodePathSegment(tagId)}`);
	},

	/** `GET /v1/tags`: the tag names the caller uses, paged */
	searchTags: async (params = {}) => {
		const response = await axiosInstance.get('/v1/tags', {
			params: applyTransform(params, [
				camelToSnakeKeys(),
			]),
		});
		return applyTransform(response.data, [
			snakeToCamelKeys(),
		]);
	},
});
