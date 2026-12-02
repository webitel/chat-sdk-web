import { afterEach, describe, expect, it, vi } from 'vitest';

import { createServiceConfig } from '../../configs';
import { createThread } from '../classes/Thread.class';
import { createThreadsService } from '../threadsService';
import type { ThreadModel } from '../types/Thread.types';

const serviceConfig = createServiceConfig({
	baseUrl: 'https://example.test',
	accessToken: 'token',
});
const service = createThreadsService(serviceConfig);

afterEach(() => {
	vi.restoreAllMocks();
});

describe('thread management', () => {
	it('creates a direct thread and returns it as an IThread', async () => {
		const post = vi
			.spyOn(serviceConfig.axiosInstance, 'post')
			.mockResolvedValue({
				data: {
					thread: {
						id: 't-new',
						variables: {
							customer_name: 'Ann',
						},
					},
				},
			});

		const thread = await service.createThread({
			direct: {
				member: {
					sub: 's-1',
					iss: 'i-1',
				},
			},
		});

		expect(post).toHaveBeenCalledWith('/v1/threads', {
			direct: {
				member: {
					sub: 's-1',
					iss: 'i-1',
				},
			},
		});
		expect(thread.id).toBe('t-new');
		expect(thread.variables).toEqual({
			customer_name: 'Ann',
		});
		expect(typeof thread.sendMessage).toBe('function');
	});

	it('rejects when the created thread comes back without an id', async () => {
		vi.spyOn(serviceConfig.axiosInstance, 'post').mockResolvedValue({
			data: {},
		});

		await expect(
			service.createThread({
				direct: {},
			}),
		).rejects.toThrow('POST /v1/threads returned no thread');
	});

	it('fetches counters and the unread summary, camelCased', async () => {
		const get = vi
			.spyOn(serviceConfig.axiosInstance, 'get')
			.mockResolvedValueOnce({
				data: {
					all: {
						total: 5,
						unread_chats: 2,
					},
				},
			})
			.mockResolvedValueOnce({
				data: {
					unread_chats: 2,
					unread_messages: '9',
				},
			});

		const counters = await service.fetchCounters({
			types: [
				'DIRECT',
			],
		});
		const summary = await service.fetchUnreadSummary();

		expect(get).toHaveBeenNthCalledWith(1, '/v1/threads/counters', {
			params: {
				types: [
					'DIRECT',
				],
			},
		});
		expect(get).toHaveBeenNthCalledWith(2, '/v1/threads/unread');
		expect(counters).toEqual({
			all: {
				total: 5,
				unreadChats: 2,
			},
		});
		expect(summary).toEqual({
			unreadChats: 2,
			unreadMessages: '9',
		});
	});

	it('a thread sets its CRM contact and moves between bot and operator', async () => {
		const put = vi.spyOn(serviceConfig.axiosInstance, 'put').mockResolvedValue({
			data: {
				crm_contact_id: 'crm-1',
			},
		});
		const post = vi
			.spyOn(serviceConfig.axiosInstance, 'post')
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

		const result = await thread.setCrmContact('crm-1');
		await thread.takeOverFromBot();
		await thread.handBackToBot();

		expect(put).toHaveBeenCalledWith('/v1/threads/t-1/crm_contact', {
			crm_contact_id: 'crm-1',
		});
		expect(result).toEqual({
			crmContactId: 'crm-1',
		});
		expect(post).toHaveBeenNthCalledWith(1, '/v1/threads/t-1/bot/takeover', {});
		expect(post).toHaveBeenNthCalledWith(2, '/v1/threads/t-1/bot/handback', {});
	});
});
