import { afterEach, describe, expect, it, vi } from 'vitest';

import { createServiceConfig } from '../../../../configs';
import { createThread } from '../../../classes/Thread.class';
import { createThreadsService } from '../../../threadsService';
import type { ThreadModel } from '../../../types/Thread.types';
import type { ThreadMemberModel } from '../types/ThreadMember.types';

const serviceConfig = createServiceConfig({
	baseUrl: 'https://example.test',
	accessToken: 'token',
});

const thread = createThread(
	{
		id: 't-1',
		members: [
			{
				id: 'mem-1',
				contact: {
					sub: 's-1',
					iss: 'i-1',
				},
			} as ThreadMemberModel,
		],
	} as ThreadModel,
	{
		serviceConfig,
	},
);

const contact = {
	sub: 's-2',
	iss: 'i-2',
};

afterEach(() => {
	vi.restoreAllMocks();
});

describe('thread previews', () => {
	it('gives, removes and upgrades a preview', async () => {
		const post = vi
			.spyOn(serviceConfig.axiosInstance, 'post')
			.mockResolvedValueOnce({
				data: {
					preview: {
						id: 'p-1',
						thread_id: 't-1',
						expires_at: '1700000060000',
					},
				},
			})
			.mockResolvedValueOnce({
				data: {},
			})
			.mockResolvedValueOnce({
				data: {
					member: {
						id: 'mem-2',
						contact,
						role: 'ROLE_MEMBER',
					},
				},
			});

		const given = await thread.givePreview({
			contact,
			durationMs: '60000',
		});
		await thread.removeFromPreview({
			contact,
		});
		const member = await thread.upgradePreviewToFullMember({
			contact,
			role: 'ROLE_MEMBER',
		});

		expect(post).toHaveBeenNthCalledWith(1, '/v1/threads/t-1/preview', {
			contact,
			duration_ms: '60000',
		});
		expect(post).toHaveBeenNthCalledWith(2, '/v1/threads/t-1/preview/remove', {
			contact,
		});
		expect(post).toHaveBeenNthCalledWith(3, '/v1/threads/t-1/preview/upgrade', {
			contact,
			role: 'ROLE_MEMBER',
		});
		expect(given).toEqual({
			preview: {
				id: 'p-1',
				threadId: 't-1',
				expiresAt: '1700000060000',
			},
		});
		expect(member.id).toBe('mem-2');
		expect(typeof member.removeFromThread).toBe('function');
	});

	it.each([
		{},
		{
			member: {
				id: 'mem-2',
			},
		},
	])('rejects an upgrade that returns no member with a contact: %j', async (data) => {
		vi.spyOn(serviceConfig.axiosInstance, 'post').mockResolvedValue({
			data,
		});

		await expect(
			createThreadsService(serviceConfig).upgradePreviewToFullMember('t-1', {
				contact,
			}),
		).rejects.toThrow('preview upgrade returned no member');
	});
});

describe('member permissions', () => {
	it('a member fetches its permissions', async () => {
		const get = vi.spyOn(serviceConfig.axiosInstance, 'get').mockResolvedValue({
			data: {
				permissions: {
					member_id: 'mem-1',
					can_send_messages: true,
				},
			},
		});

		const permissions = await thread.members[0].fetchPermissions();

		expect(get).toHaveBeenCalledWith(
			'/v1/threads/t-1/members/mem-1/permissions',
		);
		expect(permissions).toEqual({
			memberId: 'mem-1',
			canSendMessages: true,
		});
	});

	it('a member updates its permissions with query params and no body', async () => {
		const patch = vi
			.spyOn(serviceConfig.axiosInstance, 'patch')
			.mockResolvedValue({
				data: {
					permissions: {
						can_delete_messages: false,
					},
				},
			});

		const permissions = await thread.members[0].updatePermissions({
			canDeleteMessages: false,
		});

		expect(patch).toHaveBeenCalledWith(
			'/v1/threads/t-1/members/mem-1/permissions',
			undefined,
			{
				params: {
					can_delete_messages: false,
				},
			},
		);
		expect(permissions).toEqual({
			canDeleteMessages: false,
		});
	});

	it('reads missing permissions as none', async () => {
		vi.spyOn(serviceConfig.axiosInstance, 'get').mockResolvedValue({
			data: {},
		});

		await expect(
			createThreadsService(serviceConfig).fetchMemberPermissions(
				't-1',
				'mem-1',
			),
		).resolves.toEqual({});
	});
});
