import { describe, expect, it, vi } from 'vitest';

import { createServiceConfig } from '../../configs';
import { createMessage } from '../classes/Message.class';
import type { MessageModel } from '../types/Message.types';

const serviceConfig = createServiceConfig({
	baseUrl: 'https://example.test',
	accessToken: 'token',
});

const rawMessage = {
	id: 'msg-raw-1',
} as MessageModel;

describe('createMessage', () => {
	it('exposes message fields and serviceConfig from the model + constructor', () => {
		const message = createMessage(rawMessage, {
			serviceConfig,
		});

		expect(message.id).toBe('msg-raw-1');
		expect(message.serviceConfig).toBe(serviceConfig);
	});

	it('markRead posts the message seq to POST /v1/threads/{threadId}/read', async () => {
		const config = createServiceConfig({
			baseUrl: 'https://example.test',
			accessToken: 'token',
		});
		const post = vi.spyOn(config.axiosInstance, 'post').mockResolvedValue({
			data: {},
		});
		const message = createMessage(
			{
				id: 'm-1',
				threadId: 't-1',
				seq: '7',
			} as MessageModel,
			{
				serviceConfig: config,
			},
		);

		await message.markRead();

		expect(post).toHaveBeenCalledWith('/v1/threads/t-1/read', {
			id: 'm-1',
			up_to_seq: '7',
		});
	});

	it('markRead falls back to the message id when the message has no seq', async () => {
		const config = createServiceConfig({
			baseUrl: 'https://example.test',
			accessToken: 'token',
		});
		const post = vi.spyOn(config.axiosInstance, 'post').mockResolvedValue({
			data: {},
		});
		const message = createMessage(
			{
				id: 'm-1',
				threadId: 't-1',
			} as MessageModel,
			{
				serviceConfig: config,
			},
		);

		await message.markRead();

		expect(post).toHaveBeenCalledWith('/v1/threads/t-1/read', {
			id: 'm-1',
		});
	});

	it('markRead rejects when the message has no threadId', async () => {
		const message = createMessage(rawMessage, {
			serviceConfig,
		});

		await expect(message.markRead()).rejects.toThrow('Message has no threadId');
	});

	it('edit sends the body to PATCH /v1/messages/{id}', async () => {
		const config = createServiceConfig({
			baseUrl: 'https://example.test',
			accessToken: 'token',
		});
		const patch = vi.spyOn(config.axiosInstance, 'patch').mockResolvedValue({
			data: {
				version: 2,
				edited_at: '100',
			},
		});
		const message = createMessage(rawMessage, {
			serviceConfig: config,
		});

		await expect(message.edit('new text')).resolves.toEqual({
			version: 2,
			editedAt: '100',
		});
		expect(patch).toHaveBeenCalledWith('/v1/messages/msg-raw-1', {
			body: 'new text',
		});
	});

	it('delete posts the message id to POST /v1/messages/delete', async () => {
		const config = createServiceConfig({
			baseUrl: 'https://example.test',
			accessToken: 'token',
		});
		const post = vi.spyOn(config.axiosInstance, 'post').mockResolvedValue({
			data: {
				deleted_ids: [
					'msg-raw-1',
				],
			},
		});
		const message = createMessage(rawMessage, {
			serviceConfig: config,
		});

		await expect(message.delete()).resolves.toEqual({
			deletedIds: [
				'msg-raw-1',
			],
		});
		expect(post).toHaveBeenCalledWith('/v1/messages/delete', {
			ids: [
				'msg-raw-1',
			],
		});
	});

	it('setReaction posts snake_case params to POST /v1/messages/{id}/reaction', async () => {
		const config = createServiceConfig({
			baseUrl: 'https://example.test',
			accessToken: 'token',
		});
		const post = vi.spyOn(config.axiosInstance, 'post').mockResolvedValue({
			data: {},
		});
		const message = createMessage(rawMessage, {
			serviceConfig: config,
		});

		await message.setReaction({
			emoji: '👍',
			sendId: 's-1',
		});

		expect(post).toHaveBeenCalledWith('/v1/messages/msg-raw-1/reaction', {
			emoji: '👍',
			send_id: 's-1',
		});
	});
});
