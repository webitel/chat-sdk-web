import { applyTransform } from '@webitel/api-services/api/transformers';

import type { ServiceConfig } from '../../configs';
import { encodePathSegment } from '../../shared/utils/encodePathSegment';
import {
	camelToSnakeKeys,
	snakeToCamelKeys,
} from '../../shared/utils/keysOnlyTransforms';
import type {
	MessageHistorySearchRawResponse,
	MessageRevisionsRawResponse,
	MessageSearchParams,
} from '../types/Message.types';

/**
 * Full-text search over message bodies, and a message's edit history.
 * @see webitel-im-api-gateway-v1-messagehistory
 */
interface IMessageSearchApiService {
	searchMessages: (
		params?: MessageSearchParams,
	) => Promise<MessageHistorySearchRawResponse>;
	getRevisions: (messageId: string) => Promise<MessageRevisionsRawResponse>;
}

export const getMessageSearchService = ({
	axiosInstance,
}: ServiceConfig): IMessageSearchApiService => ({
	/**
	 * `GET /v1/messages/search`: in one thread with `threadId`, otherwise in
	 * every thread of the caller. Each hit carries its `threadId`.
	 */
	searchMessages: async ({
		cursorId,
		cursorBefore,
		cursorAround,
		...params
	} = {}) => {
		const response = await axiosInstance.get('/v1/messages/search', {
			params: {
				...(applyTransform(params, [
					// `fields` are field names: `createdAt` → `created_at`
					camelToSnakeKeys({
						convertArrayValues: [
							'fields',
						],
					}),
				]) as Record<string, unknown>),
				// nested proto fields: the gateway reads them as dotted names
				'cursor.id': cursorId,
				'cursor.before': cursorBefore,
				'cursor.around': cursorAround,
			},
		});
		return applyTransform(response.data, [
			snakeToCamelKeys({
				stopPaths: [
					'items.metadata',
				],
			}),
		]);
	},

	/** `GET /v1/messages/{messageId}/revisions`: oldest first */
	getRevisions: async (messageId) => {
		const response = await axiosInstance.get(
			`/v1/messages/${encodePathSegment(messageId)}/revisions`,
		);
		return applyTransform(response.data, [
			snakeToCamelKeys(),
		]);
	},
});
