import { afterEach, describe, expect, it, vi } from 'vitest';

import { createServiceConfig } from '../../configs';
import { createUpdatesService } from '../updatesService';

const serviceConfig = createServiceConfig({
	baseUrl: 'https://example.test',
	accessToken: 'token',
});

afterEach(() => {
	vi.restoreAllMocks();
});

describe('fetchUpdates', () => {
	it('posts the cursor to /v1/updates and returns SDK threads and messages', async () => {
		const post = vi
			.spyOn(serviceConfig.axiosInstance, 'post')
			.mockResolvedValue({
				data: {
					cursor: 'c-2',
					resync: false,
					threads: [
						{
							thread_id: 't-1',
							unread_count: '3',
							tags: {
								items: [
									'vip_customer',
								],
							},
							deleted_message_ids: [
								'm_old',
							],
							dialog: {
								id: 't-1',
								variables: {
									customer_name: {
										value: 'Ann',
									},
								},
							},
							messages: [
								{
									id: 'm-2',
									seq: '7',
									metadata: {
										order_id: '42',
									},
								},
							],
							top_message: {
								id: 'm-2',
							},
						},
					],
				},
			});

		const result =
			await createUpdatesService(serviceConfig).fetchUpdates('c-1');

		expect(post).toHaveBeenCalledWith('/v1/updates', {
			cursor: 'c-1',
		});
		expect(result.cursor).toBe('c-2');
		expect(result.resync).toBe(false);

		const [changes] = result.threads;
		expect(changes.threadId).toBe('t-1');
		expect(changes.unreadCount).toBe('3');
		expect(changes.tags).toEqual({
			items: [
				'vip_customer',
			],
		});
		expect(changes.deletedMessageIds).toEqual([
			'm_old',
		]);

		expect(changes.dialog?.id).toBe('t-1');
		expect(typeof changes.dialog?.markRead).toBe('function');
		expect(changes.dialog?.variables).toEqual({
			customer_name: {
				value: 'Ann',
			},
		});

		const [message] = changes.messages;
		expect(message.id).toBe('m-2');
		expect(message.threadId).toBe('t-1');
		expect(message.metadata).toEqual({
			order_id: '42',
		});
		expect(typeof message.edit).toBe('function');
		expect(changes.topMessage?.threadId).toBe('t-1');
	});

	it('reads missing lists as empty and leaves dialog unset', async () => {
		vi.spyOn(serviceConfig.axiosInstance, 'post').mockResolvedValue({
			data: {
				cursor: 'c-1',
				resync: true,
				threads: [
					{
						thread_id: 't-1',
					},
				],
			},
		});

		const result = await createUpdatesService(serviceConfig).fetchUpdates();

		expect(result.resync).toBe(true);
		expect(result.threads[0].messages).toEqual([]);
		expect(result.threads[0].dialog).toBeUndefined();
	});

	it('returns no threads when the response has none', async () => {
		vi.spyOn(serviceConfig.axiosInstance, 'post').mockResolvedValue({
			data: {
				cursor: 'c-1',
			},
		});

		const result =
			await createUpdatesService(serviceConfig).fetchUpdates('c-1');

		expect(result.threads).toEqual([]);
	});
});
