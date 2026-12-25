import { describe, expect, it } from 'vitest';
import {
	mockAxios,
	testServiceConfig,
} from '../../../../shared/__tests__/helpers/restTestUtils';
import { createThread } from '../../../classes/Thread.class';
import { createThreadsService } from '../../../threadsService';
import type { ThreadModel } from '../../../types/Thread.types';
import { snooze } from '../utils/snooze';
import { unsnooze } from '../utils/unsnooze';

describe('thread snooze', () => {
	it('snoozes with POST /v1/threads/{threadId}/snooze', async () => {
		const serviceConfig = testServiceConfig();
		const post = mockAxios(serviceConfig, 'post');

		await snooze(serviceConfig)('t-1');

		expect(post).toHaveBeenCalledWith('/v1/threads/t-1/snooze');
	});

	it('unsnoozes with DELETE /v1/threads/{threadId}/snooze', async () => {
		const serviceConfig = testServiceConfig();
		const remove = mockAxios(serviceConfig, 'delete');

		await unsnooze(serviceConfig)('t-1');

		expect(remove).toHaveBeenCalledWith('/v1/threads/t-1/snooze');
	});

	it('keeps a threadId with path characters inside its own segment', async () => {
		const serviceConfig = testServiceConfig();
		const remove = mockAxios(serviceConfig, 'delete');

		await unsnooze(serviceConfig)('a/b#');

		expect(remove).toHaveBeenCalledWith('/v1/threads/a%2Fb%23/snooze');
	});

	it('does not send a threadId with a dot segment inside', async () => {
		const serviceConfig = testServiceConfig();
		const remove = mockAxios(serviceConfig, 'delete');

		await expect(unsnooze(serviceConfig)('abc/../left')).rejects.toThrow(
			'Invalid URL path segment',
		);
		expect(remove).not.toHaveBeenCalled();
	});

	it('does not send a tag named as a dot segment', async () => {
		const serviceConfig = testServiceConfig();
		const remove = mockAxios(serviceConfig, 'delete');

		await expect(
			createThreadsService(serviceConfig).removeTag('t-1', '..'),
		).rejects.toThrow('Invalid URL path segment');
		expect(remove).not.toHaveBeenCalled();
	});

	it('adds a tag with POST /v1/threads/{threadId}/tags', async () => {
		const serviceConfig = testServiceConfig();
		const post = mockAxios(serviceConfig, 'post', {
			id: 'tag-1',
			tag: 'vip_customer',
			thread_id: 't-1',
			created_at: '1700000000000',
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
		const serviceConfig = testServiceConfig();
		const remove = mockAxios(serviceConfig, 'delete');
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
		const serviceConfig = testServiceConfig();
		const get = mockAxios(serviceConfig, 'get', {
			tags: [
				'vip_customer',
			],
			next: true,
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
		const serviceConfig = testServiceConfig();
		const post = mockAxios(serviceConfig, 'post');
		const remove = mockAxios(serviceConfig, 'delete');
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
