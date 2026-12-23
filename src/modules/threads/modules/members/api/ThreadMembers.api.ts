import { applyTransform } from '@webitel/api-services/api/transformers';

import type { ServiceConfig } from '../../../../configs';
import { encodePathSegment } from '../../../../shared/utils/encodePathSegment';
import {
	snakeToCamelKeys,
	userDataKeys,
} from '../../../../shared/utils/keysOnlyTransforms';
import type {
	ThreadAddMemberParams,
	ThreadAddMemberResponse,
	ThreadRemoveMemberParams,
	ThreadRemoveMemberResponse,
	ThreadTransferParams,
	ThreadTransferResponse,
} from '../types/ThreadMember.types';

interface IThreadMembersApiService {
	addMember: (
		threadId: string,
		params: ThreadAddMemberParams,
	) => Promise<ThreadAddMemberResponse>;
	removeMember: (
		threadId: string,
		params: ThreadRemoveMemberParams,
	) => Promise<ThreadRemoveMemberResponse>;
	transfer: (
		threadId: string,
		params: ThreadTransferParams,
	) => Promise<ThreadTransferResponse>;
}

export const getThreadMembersService = ({
	axiosInstance,
}: ServiceConfig): IThreadMembersApiService => ({
	/**
	 * `POST /v1/threads/{threadId}/members`
	 *
	 * Flattens `{ contact: { sub, iss }, role }` into the payload shape
	 * expected by the gateway.
	 */
	addMember: async (
		threadId: string,
		{ contact, role }: ThreadAddMemberParams,
	): Promise<ThreadAddMemberResponse> => {
		const response = await axiosInstance.post(
			`/v1/threads/${encodePathSegment(threadId)}/members`,
			{
				contact: {
					sub: contact.sub,
					iss: contact.iss,
				},
				role,
			},
		);
		return applyTransform(response.data, [
			snakeToCamelKeys({
				skipKeys: userDataKeys,
			}),
		]);
	},

	/**
	 * `DELETE /v1/threads/{threadId}/members/{memberId}`
	 *
	 * Identifies the member to remove via the `memberId` path segment.
	 */
	removeMember: async (
		threadId: string,
		{ id: memberId }: ThreadRemoveMemberParams,
	): Promise<ThreadRemoveMemberResponse> => {
		const response = await axiosInstance.delete(
			`/v1/threads/${encodePathSegment(threadId)}/members/${encodePathSegment(memberId)}`,
		);
		return applyTransform(response.data, [
			snakeToCamelKeys({
				skipKeys: userDataKeys,
			}),
		]);
	},

	/**
	 * `POST /v1/threads/{threadId}/transfer`
	 *
	 * Adds the given contact to the thread and removes the caller in a single
	 * operation. Body shape mirrors `addMember`.
	 */
	transfer: async (
		threadId: string,
		{ contact, role }: ThreadTransferParams,
	): Promise<ThreadTransferResponse> => {
		const response = await axiosInstance.post(
			`/v1/threads/${encodePathSegment(threadId)}/transfer`,
			{
				contact: {
					sub: contact.sub,
					iss: contact.iss,
				},
				role,
			},
		);
		return applyTransform(response.data, [
			snakeToCamelKeys({
				skipKeys: userDataKeys,
			}),
		]);
	},
});
