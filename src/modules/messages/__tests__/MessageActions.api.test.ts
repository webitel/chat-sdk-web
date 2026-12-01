import { describe, expect, it, vi } from 'vitest';

import { createServiceConfig } from '../../configs';
import { createMessagesService } from '../messagesService';

const setup = () => {
	const serviceConfig = createServiceConfig({
		baseUrl: 'https://example.test',
		accessToken: 'token',
	});
	return {
		serviceConfig,
		service: createMessagesService(serviceConfig),
	};
};

describe('message actions', () => {
	it('edits with PATCH /v1/messages/{id} and camelCases the response', async () => {
		const { serviceConfig, service } = setup();
		const patch = vi
			.spyOn(serviceConfig.axiosInstance, 'patch')
			.mockResolvedValue({
				data: {
					id: 'm-1',
					edited_at: '1700000000000',
					version: 2,
				},
			});

		const result = await service.editMessage('m-1', {
			body: 'fixed_typo',
		});

		expect(patch).toHaveBeenCalledWith('/v1/messages/m-1', {
			body: 'fixed_typo',
		});
		expect(result).toEqual({
			id: 'm-1',
			editedAt: '1700000000000',
			version: 2,
		});
	});

	it('deletes with POST /v1/messages/delete, ids sent and returned as they are', async () => {
		const { serviceConfig, service } = setup();
		const post = vi
			.spyOn(serviceConfig.axiosInstance, 'post')
			.mockResolvedValue({
				data: {
					deleted_ids: [
						'm_1',
					],
					skipped: [
						{
							id: 'm_2',
							reason: 'NOT_AUTHOR',
						},
					],
					deleted_at: '1700000000000',
				},
			});

		const result = await service.deleteMessages([
			'm_1',
			'm_2',
		]);

		expect(post).toHaveBeenCalledWith('/v1/messages/delete', {
			ids: [
				'm_1',
				'm_2',
			],
		});
		expect(result).toEqual({
			deletedIds: [
				'm_1',
			],
			skipped: [
				{
					id: 'm_2',
					reason: 'NOT_AUTHOR',
				},
			],
			deletedAt: '1700000000000',
		});
	});

	it('reacts with POST /v1/messages/{id}/reaction in snake_case', async () => {
		const { serviceConfig, service } = setup();
		const post = vi
			.spyOn(serviceConfig.axiosInstance, 'post')
			.mockResolvedValue({
				data: {
					action: 'SET',
					emoji: '👍',
					reacted_at: '1700000000000',
				},
			});

		const result = await service.setReaction('m-1', {
			emoji: '👍',
			sendId: 'echo-1',
		});

		expect(post).toHaveBeenCalledWith('/v1/messages/m-1/reaction', {
			emoji: '👍',
			send_id: 'echo-1',
		});
		expect(result).toEqual({
			action: 'SET',
			emoji: '👍',
			reactedAt: '1700000000000',
		});
	});

	it('marks read with POST /v1/threads/{threadId}/read', async () => {
		const { serviceConfig, service } = setup();
		const post = vi
			.spyOn(serviceConfig.axiosInstance, 'post')
			.mockResolvedValue({
				data: {},
			});

		await service.markRead('t-1', {
			upToSeq: '42',
		});

		expect(post).toHaveBeenCalledWith('/v1/threads/t-1/read', {
			up_to_seq: '42',
		});
	});

	it('sends typing with POST /v1/threads/{threadId}/typing', async () => {
		const { serviceConfig, service } = setup();
		const post = vi
			.spyOn(serviceConfig.axiosInstance, 'post')
			.mockResolvedValue({
				data: {},
			});

		await service.sendTyping('t-1', {
			previewText: 'Hel',
			timeoutMs: 5000,
		});
		await service.sendTyping('t-1');

		expect(post).toHaveBeenNthCalledWith(1, '/v1/threads/t-1/typing', {
			preview_text: 'Hel',
			timeout_ms: 5000,
		});
		expect(post).toHaveBeenNthCalledWith(2, '/v1/threads/t-1/typing', {});
	});

	it('sends a button press with POST /v1/messages/interactive/{id}/callback', async () => {
		const { serviceConfig, service } = setup();
		const post = vi
			.spyOn(serviceConfig.axiosInstance, 'post')
			.mockResolvedValue({
				data: {
					button_code: 'yes_please',
					in_reply_to: 'm-1',
					reacted_at: '1700000000000',
				},
			});

		const result = await service.sendInteractiveCallback('m-1', {
			buttonCode: 'yes_please',
			callbackData: 'order_42',
		});

		expect(post).toHaveBeenCalledWith('/v1/messages/interactive/m-1/callback', {
			button_code: 'yes_please',
			callback_data: 'order_42',
		});
		expect(result).toEqual({
			buttonCode: 'yes_please',
			inReplyTo: 'm-1',
			reactedAt: '1700000000000',
		});
	});
});
