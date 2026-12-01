import { afterEach, describe, expect, it, vi } from 'vitest';

import { createServiceConfig } from '../../configs';
import { createMessage } from '../classes/Message.class';
import { createMessagesService } from '../messagesService';
import type { MessageModel } from '../types/Message.types';

const serviceConfig = createServiceConfig({
	baseUrl: 'https://example.test',
	accessToken: 'token',
});
const service = createMessagesService(serviceConfig);

afterEach(() => {
	vi.restoreAllMocks();
});

describe('message search', () => {
	it('searches with GET /v1/messages/search, cursor as dotted params', async () => {
		const get = vi.spyOn(serviceConfig.axiosInstance, 'get').mockResolvedValue({
			data: {
				items: [
					{
						id: 'm-1',
						thread_id: 't-1',
						metadata: {
							order_id: '42',
						},
					},
				],
				next_cursor: {
					id: 'm-0',
				},
			},
		});

		const result = await service.searchMessages({
			q: 'refund',
			threadId: 't-1',
			senderIds: [
				'c_1',
			],
			cursorId: 'm-9',
			cursorBefore: true,
			size: 20,
			fields: [
				'threadId',
				'body',
			],
		});

		expect(get).toHaveBeenCalledWith('/v1/messages/search', {
			params: {
				q: 'refund',
				thread_id: 't-1',
				sender_ids: [
					'c_1',
				],
				size: 20,
				fields: [
					'thread_id',
					'body',
				],
				'cursor.id': 'm-9',
				'cursor.before': true,
				'cursor.around': undefined,
			},
		});
		expect(result.nextCursor).toEqual({
			id: 'm-0',
		});
		const [hit] = result.items;
		expect(hit.id).toBe('m-1');
		expect(hit.threadId).toBe('t-1');
		expect(hit.metadata).toEqual({
			order_id: '42',
		});
		expect(typeof hit.markRead).toBe('function');
	});

	it('returns no items when nothing matches', async () => {
		vi.spyOn(serviceConfig.axiosInstance, 'get').mockResolvedValue({
			data: {},
		});

		const result = await service.searchMessages();

		expect(result.items).toEqual([]);
	});
});

describe('message revisions', () => {
	it('a message fetches its revisions, oldest first', async () => {
		const get = vi.spyOn(serviceConfig.axiosInstance, 'get').mockResolvedValue({
			data: {
				items: [
					{
						version: 1,
						action: 'MESSAGE_REVISION_ACTION_CREATED',
						body: 'helo',
						changed_at: '1700000000000',
					},
					{
						version: 2,
						action: 'MESSAGE_REVISION_ACTION_EDITED',
						body: 'hello',
						changed_at: '1700000001000',
					},
				],
			},
		});
		const message = createMessage(
			{
				id: 'm-1',
			} as MessageModel,
			{
				serviceConfig,
			},
		);

		const revisions = await message.fetchRevisions();

		expect(get).toHaveBeenCalledWith('/v1/messages/m-1/revisions');
		expect(revisions).toEqual([
			{
				version: 1,
				action: 'MESSAGE_REVISION_ACTION_CREATED',
				body: 'helo',
				changedAt: '1700000000000',
			},
			{
				version: 2,
				action: 'MESSAGE_REVISION_ACTION_EDITED',
				body: 'hello',
				changedAt: '1700000001000',
			},
		]);
	});

	it('reads a message that never changed as no revisions', async () => {
		vi.spyOn(serviceConfig.axiosInstance, 'get').mockResolvedValue({
			data: {},
		});

		await expect(service.fetchMessageRevisions('m-1')).resolves.toEqual([]);
	});
});
