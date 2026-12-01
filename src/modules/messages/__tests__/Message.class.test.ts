import { afterEach, describe, expect, it, vi } from 'vitest';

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
	afterEach(() => {
		vi.restoreAllMocks();
	});

	it('exposes message fields and serviceConfig from the model + constructor', () => {
		const message = createMessage(rawMessage, {
			serviceConfig,
		});

		expect(message.id).toBe('msg-raw-1');
		expect(message.serviceConfig).toBe(serviceConfig);
	});

	it('edit, delete and react act on this message', async () => {
		const message = createMessage(rawMessage, {
			serviceConfig,
		});
		const patch = vi
			.spyOn(serviceConfig.axiosInstance, 'patch')
			.mockResolvedValue({
				data: {},
			});
		const post = vi
			.spyOn(serviceConfig.axiosInstance, 'post')
			.mockResolvedValue({
				data: {},
			});

		await message.edit('new body');
		await message.delete();
		await message.react('');

		expect(patch).toHaveBeenCalledWith('/v1/messages/msg-raw-1', {
			body: 'new body',
		});
		expect(post).toHaveBeenCalledWith('/v1/messages/delete', {
			ids: [
				'msg-raw-1',
			],
		});
		expect(post).toHaveBeenCalledWith('/v1/messages/msg-raw-1/reaction', {
			emoji: '',
		});
	});

	it('markRead reads its thread up to this message', async () => {
		const message = createMessage(
			{
				...rawMessage,
				threadId: 't-1',
			},
			{
				serviceConfig,
			},
		);
		const post = vi
			.spyOn(serviceConfig.axiosInstance, 'post')
			.mockResolvedValue({
				data: {},
			});

		await message.markRead();

		expect(post).toHaveBeenCalledWith('/v1/threads/t-1/read', {
			id: 'msg-raw-1',
		});
	});

	it('markRead rejects when the message has no threadId', async () => {
		const message = createMessage(rawMessage, {
			serviceConfig,
		});

		await expect(message.markRead()).rejects.toThrow(
			'Message msg-raw-1 has no threadId',
		);
	});

	it('sendInteractiveCallback reports a press on this message', async () => {
		const message = createMessage(rawMessage, {
			serviceConfig,
		});
		const post = vi
			.spyOn(serviceConfig.axiosInstance, 'post')
			.mockResolvedValue({
				data: {},
			});

		await message.sendInteractiveCallback({
			buttonCode: 'yes',
		});

		expect(post).toHaveBeenCalledWith(
			'/v1/messages/interactive/msg-raw-1/callback',
			{
				button_code: 'yes',
			},
		);
	});
});
