import { afterEach, describe, expect, it, vi } from 'vitest';

import { createServiceConfig } from '../../configs';
import { createContact } from '../../contacts/classes/Contact.class';
import type { ContactModel } from '../../contacts/types/Contact.types';
import { createThread } from '../../threads/classes/Thread.class';
import type { ThreadModel } from '../../threads/types/Thread.types';
import { createMessage } from '../classes/Message.class';
import { createMessagesService } from '../messagesService';
import type { MessageModel } from '../types/Message.types';

const serviceConfig = createServiceConfig({
	baseUrl: 'https://example.test',
	accessToken: 'token',
});
const service = createMessagesService(serviceConfig);

const spyPost = (data: unknown = {}) =>
	vi.spyOn(serviceConfig.axiosInstance, 'post').mockResolvedValue({
		data,
	});

afterEach(() => {
	vi.restoreAllMocks();
});

describe('message kinds', () => {
	it.each([
		[
			'sendContactMessage',
			'/v1/messages/contact',
		],
		[
			'sendLocationMessage',
			'/v1/messages/location',
		],
		[
			'sendInteractiveMessage',
			'/v1/messages/interactive',
		],
		[
			'sendInternalNote',
			'/v1/messages/internal',
		],
	] as const)('%s posts to %s, keeping metadata keys as given', async (method, url) => {
		const post = spyPost({
			id: 'm-1',
			to: {
				thread_id: 't-1',
			},
		});

		const result = await service[method]({
			to: {
				threadId: 't-1',
			},
			sendId: 'echo-1',
			metadata: {
				orderId: '42',
			},
		});

		expect(post).toHaveBeenCalledWith(url, {
			to: {
				thread_id: 't-1',
			},
			send_id: 'echo-1',
			metadata: {
				orderId: '42',
			},
		});
		expect(result).toEqual({
			id: 'm-1',
			to: {
				threadId: 't-1',
			},
		});
	});

	it('forwards with POST /v1/messages/forward, ids as sent', async () => {
		const post = spyPost({
			ids: [
				'copy_1',
			],
			thread_id: 't-2',
		});

		const result = await service.forwardMessages({
			messageIds: [
				'm_1',
			],
			to: {
				contact: {
					sub: 's',
					iss: 'i',
				},
			},
		});

		expect(post).toHaveBeenCalledWith('/v1/messages/forward', {
			message_ids: [
				'm_1',
			],
			to: {
				contact: {
					sub: 's',
					iss: 'i',
				},
			},
		});
		expect(result).toEqual({
			ids: [
				'copy_1',
			],
			threadId: 't-2',
		});
	});
});

describe('peer senders', () => {
	const thread = createThread(
		{
			id: 't-1',
		} as ThreadModel,
		{
			serviceConfig,
		},
	);
	const contact = createContact(
		{
			sub: 's-1',
			iss: 'i-1',
		} as ContactModel,
		{
			serviceConfig,
		},
	);

	it('a thread sends contact cards, locations, interactive messages and notes to itself', async () => {
		const post = spyPost();

		await thread.sendContact(
			{
				name: 'Ann',
				phoneNumber: '+380000000000',
			},
			{
				sendId: 'echo-1',
			},
		);
		await thread.sendLocation({
			latitude: 50.45,
			longitude: 30.52,
		});
		await thread.sendInteractive({
			body: 'Pick one',
		});
		await thread.sendInternalNote({
			body: 'VIP',
		});

		const to = {
			thread_id: 't-1',
		};
		expect(post).toHaveBeenNthCalledWith(1, '/v1/messages/contact', {
			name: 'Ann',
			phone_number: '+380000000000',
			to,
			send_id: 'echo-1',
		});
		expect(post).toHaveBeenNthCalledWith(2, '/v1/messages/location', {
			latitude: 50.45,
			longitude: 30.52,
			to,
		});
		expect(post).toHaveBeenNthCalledWith(3, '/v1/messages/interactive', {
			body: 'Pick one',
			to,
		});
		expect(post).toHaveBeenNthCalledWith(4, '/v1/messages/internal', {
			body: 'VIP',
			to,
		});
	});

	it('a contact sends to itself as the peer', async () => {
		const post = spyPost();

		await contact.sendLocation({
			latitude: 1,
			longitude: 2,
		});

		expect(post).toHaveBeenCalledWith('/v1/messages/location', {
			latitude: 1,
			longitude: 2,
			to: {
				contact: {
					sub: 's-1',
					iss: 'i-1',
				},
			},
		});
	});

	it('a message forwards itself', async () => {
		const post = spyPost();
		const message = createMessage(
			{
				id: 'm-1',
			} as MessageModel,
			{
				serviceConfig,
			},
		);

		await message.forward({
			threadId: 't-9',
		});

		expect(post).toHaveBeenCalledWith('/v1/messages/forward', {
			message_ids: [
				'm-1',
			],
			to: {
				thread_id: 't-9',
			},
		});
	});
});
