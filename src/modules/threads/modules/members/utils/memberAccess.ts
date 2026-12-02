import type { ServiceConfig } from '../../../../configs';
import { getThreadMemberAccessService } from '../api/ThreadMemberAccess.api';
import type {
	ThreadGivePreviewParams,
	ThreadGivePreviewResponse,
	ThreadMemberPermissions,
	ThreadMemberPermissionsUpdate,
	ThreadRemoveFromPreviewParams,
} from '../types/ThreadMemberAccess.types';

/** Raw `POST /v1/threads/{threadId}/preview` */
const givePreview =
	(config: ServiceConfig) =>
	async (
		threadId: string,
		params: ThreadGivePreviewParams,
	): Promise<ThreadGivePreviewResponse> =>
		getThreadMemberAccessService(config).givePreview(threadId, params);

/** Raw `POST /v1/threads/{threadId}/preview/remove` */
const removeFromPreview =
	(config: ServiceConfig) =>
	async (
		threadId: string,
		params: ThreadRemoveFromPreviewParams,
	): Promise<void> =>
		getThreadMemberAccessService(config).removeFromPreview(threadId, params);

/** `GET /v1/threads/{threadId}/members/{memberId}/permissions` */
const fetchMemberPermissions =
	(config: ServiceConfig) =>
	async (
		threadId: string,
		memberId: string,
	): Promise<ThreadMemberPermissions> =>
		getThreadMemberAccessService(config).getPermissions(threadId, memberId);

/** `PATCH /v1/threads/{threadId}/members/{memberId}/permissions` */
const updateMemberPermissions =
	(config: ServiceConfig) =>
	async (
		threadId: string,
		memberId: string,
		update: ThreadMemberPermissionsUpdate,
	): Promise<ThreadMemberPermissions> =>
		getThreadMemberAccessService(config).updatePermissions(
			threadId,
			memberId,
			update,
		);

export {
	fetchMemberPermissions,
	givePreview,
	removeFromPreview,
	updateMemberPermissions,
};
