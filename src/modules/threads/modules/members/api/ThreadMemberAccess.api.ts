import { applyTransform } from '@webitel/api-services/api/transformers';

import type { ServiceConfig } from '../../../../configs';
import { encodePathSegment } from '../../../../shared/utils/encodePathSegment';
import {
	camelToSnakeKeys,
	snakeToCamelKeys,
} from '../../../../shared/utils/keysOnlyTransforms';
import type {
	ThreadGivePreviewParams,
	ThreadGivePreviewResponse,
	ThreadMemberPermissions,
	ThreadMemberPermissionsUpdate,
	ThreadRemoveFromPreviewParams,
	ThreadUpgradePreviewParams,
	ThreadUpgradePreviewRawResponse,
} from '../types/ThreadMemberAccess.types';

/**
 * Who may see and do what in a thread: previews (time-limited read access
 * for a contact who is not a member) and members' permissions.
 * @see webitel-im-api-gateway-v1-threadpreviewservice
 * @see webitel-im-api-gateway-v1-threadpermission
 */
interface IThreadMemberAccessApiService {
	givePreview: (
		threadId: string,
		params: ThreadGivePreviewParams,
	) => Promise<ThreadGivePreviewResponse>;
	removeFromPreview: (
		threadId: string,
		params: ThreadRemoveFromPreviewParams,
	) => Promise<void>;
	upgradePreviewToFullMember: (
		threadId: string,
		params: ThreadUpgradePreviewParams,
	) => Promise<ThreadUpgradePreviewRawResponse>;
	getPermissions: (
		threadId: string,
		memberId: string,
	) => Promise<ThreadMemberPermissions>;
	updatePermissions: (
		threadId: string,
		memberId: string,
		update: ThreadMemberPermissionsUpdate,
	) => Promise<ThreadMemberPermissions>;
}

const toSnake = (params: object) =>
	applyTransform(params, [
		camelToSnakeKeys(),
	]);

const toCamel = (data: unknown) =>
	applyTransform(data, [
		snakeToCamelKeys(),
	]);

export const getThreadMemberAccessService = ({
	axiosInstance,
}: ServiceConfig): IThreadMemberAccessApiService => ({
	/** `POST /v1/threads/{threadId}/preview`; extends a preview still active */
	givePreview: async (threadId, params) => {
		const response = await axiosInstance.post(
			`/v1/threads/${encodePathSegment(threadId)}/preview`,
			toSnake(params),
		);
		return toCamel(response.data);
	},

	/** `POST /v1/threads/{threadId}/preview/remove` */
	removeFromPreview: async (threadId, params) => {
		await axiosInstance.post(
			`/v1/threads/${encodePathSegment(threadId)}/preview/remove`,
			toSnake(params),
		);
	},

	/** `POST /v1/threads/{threadId}/preview/upgrade`: revoke + add, atomically */
	upgradePreviewToFullMember: async (threadId, params) => {
		const response = await axiosInstance.post(
			`/v1/threads/${encodePathSegment(threadId)}/preview/upgrade`,
			toSnake(params),
		);
		return toCamel(response.data);
	},

	/** `GET /v1/threads/{threadId}/members/{memberId}/permissions` */
	getPermissions: async (threadId, memberId) => {
		const response = await axiosInstance.get(
			`/v1/threads/${encodePathSegment(threadId)}/members/${encodePathSegment(memberId)}/permissions`,
		);
		return toCamel(response.data).permissions ?? {};
	},

	/**
	 * `PATCH /v1/threads/{threadId}/members/{memberId}/permissions`: the gateway
	 * takes the flags as query params, not as a body
	 */
	updatePermissions: async (threadId, memberId, update) => {
		const response = await axiosInstance.patch(
			`/v1/threads/${encodePathSegment(threadId)}/members/${encodePathSegment(memberId)}/permissions`,
			undefined,
			{
				params: toSnake(update),
			},
		);
		return toCamel(response.data).permissions ?? {};
	},
});
