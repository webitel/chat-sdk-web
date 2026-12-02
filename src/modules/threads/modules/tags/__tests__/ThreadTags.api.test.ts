import { describe, expect, it, vi } from 'vitest';

import { createServiceConfig } from '../../../../configs';
import { createThread } from '../../../classes/Thread.class';
import { createThreadsService } from '../../../threadsService';
import type { ThreadModel } from '../../../types/Thread.types';
import { snooze } from '../utils/snooze';
import { unsnooze } from '../utils/unsnooze';

const setup = () =>
	createServiceConfig({
		baseUrl: 'https://example.test',
		accessToken: 'token',
	});

describe('thread snooze', () => {
	it('snoozes with POST /v1/threads/{threadId}/snooze', async () => {
		const serviceConfig = setup();
		const post = vi
			.spyOn(serviceConfig.axiosInstance, 'post')
			.mockResolvedValue({
				data: {},
			});

		await snooze(serviceConfig)('t-1');

		expect(post).toHaveBeenCalledWith('/v1/threads/t-1/snooze');
	});

	it('unsnoozes with DELETE /v1/threads/{threadId}/snooze', async () => {
		const serviceConfig = setup();
		const remove = vi
			.spyOn(serviceConfig.axiosInstance, 'delete')
			.mockResolvedValue({
				data: {},
			});

		await unsnooze(serviceConfig)('t-1');

		expect(remove).toHaveBeenCalledWith('/v1/threads/t-1/snooze');
	});

	it('adds a tag with POST /v1/threads/{threadId}/tags', async () => {
		const serviceConfig = setup();
		const post = vi
			.spyOn(serviceConfig.axiosInstance, 'post')
			.mockResolvedValue({
				data: {
					id: 'tag-1',
					tag: 'vip_customer',
					thread_id: 't-1',
					created_at: '1700000000000',
				},
			});

		const result = await createThreadsService(serviceConfig).addTag(
			't-1',
			'vip_customer',
		);

		expect(post).toHaveBeenCalledWith('/v1/threads/t-1/tags', {
			tag: 'vip_customer',
		});
		expect(result).toEqual({
			id: 'tag-1',
			tag: 'vip_customer',
			threadId: 't-1',
			createdAt: '1700000000000',
		});
	});

	it('removes a tag by name, encoded, and by id', async () => {
		const serviceConfig = setup();
		const remove = vi
			.spyOn(serviceConfig.axiosInstance, 'delete')
			.mockResolvedValue({
				data: {},
			});
		const service = createThreadsService(serviceConfig);

		await service.removeTag('t-1', 'call back');
		await service.removeTagById('tag-1');

		expect(remove).toHaveBeenNthCalledWith(
			1,
			'/v1/threads/t-1/tags/call%20back',
		);
		expect(remove).toHaveBeenNthCalledWith(2, '/v1/tags/tag-1');
	});

	it('searches tags with GET /v1/tags, names as sent', async () => {
		const serviceConfig = setup();
		const get = vi.spyOn(serviceConfig.axiosInstance, 'get').mockResolvedValue({
			data: {
				tags: [
					'vip_customer',
				],
				next: true,
			},
		});

		const result = await createThreadsService(serviceConfig).searchTags({
			page: 2,
			size: 10,
		});

		expect(get).toHaveBeenCalledWith('/v1/tags', {
			params: {
				page: 2,
				size: 10,
			},
		});
		expect(result).toEqual({
			tags: [
				'vip_customer',
			],
			next: true,
		});
	});

	it('a thread snoozes, unsnoozes, adds and removes its own tags', async () => {
		const serviceConfig = setup();
		const post = vi
			.spyOn(serviceConfig.axiosInstance, 'post')
			.mockResolvedValue({
				data: {},
			});
		const remove = vi
			.spyOn(serviceConfig.axiosInstance, 'delete')
			.mockResolvedValue({
				data: {},
			});
		const thread = createThread(
			{
				id: 't-1',
			} as ThreadModel,
			{
				serviceConfig,
			},
		);

		await thread.snooze();
		await thread.unsnooze();
		await thread.addTag('vip');
		await thread.removeTag('vip');

		expect(post).toHaveBeenNthCalledWith(1, '/v1/threads/t-1/snooze');
		expect(post).toHaveBeenNthCalledWith(2, '/v1/threads/t-1/tags', {
			tag: 'vip',
		});
		expect(remove).toHaveBeenNthCalledWith(1, '/v1/threads/t-1/snooze');
		expect(remove).toHaveBeenNthCalledWith(2, '/v1/threads/t-1/tags/vip');
	});
});
