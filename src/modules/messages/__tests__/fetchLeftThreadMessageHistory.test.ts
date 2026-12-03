import { describe, expect, it } from 'vitest';
import {
	mockAxios,
	testServiceConfig,
} from '../../shared/__tests__/helpers/restTestUtils';
import { fetchLeftThreadMessageHistory } from '../utils/fetchLeftThreadMessageHistory';

describe('fetchLeftThreadMessageHistory', () => {
	it('reads GET /v1/threads/{threadId}/left_threads/messages with snake_case params and a dotted cursor', async () => {
		const serviceConfig = testServiceConfig();
		const get = mockAxios(serviceConfig, 'get', {
			items: [],
		});

		await fetchLeftThreadMessageHistory(serviceConfig, 't-1', {
			size: 30,
			senderIds: [
				's-1',
			],
			cursorId: 'abc',
			cursorBefore: true,
			cursorAround: false,
		});

		expect(get).toHaveBeenCalledWith('/v1/threads/t-1/left_threads/messages', {
			params: {
				size: 30,
				sender_ids: [
					's-1',
				],
				'cursor.id': 'abc',
				'cursor.before': true,
				'cursor.around': false,
			},
		});
	});

	it('wraps items in Message instances and camel-cases the cursor', async () => {
		const serviceConfig = testServiceConfig();
		mockAxios(serviceConfig, 'get', {
			items: [
				{
					id: 'm-1',
				},
				{
					id: 'm-2',
				},
			],
			next_cursor: {
				cursor_id: 'c1',
			},
		});

		const result = await fetchLeftThreadMessageHistory(serviceConfig, 't-1');

		expect(result.items.map((message) => message.id)).toEqual([
			'm-1',
			'm-2',
		]);
		expect(result.items[0]?.serviceConfig).toBe(serviceConfig);
		expect(result.nextCursor).toEqual({
			cursorId: 'c1',
		});
	});

	it('normalises missing items to an empty list', async () => {
		const serviceConfig = testServiceConfig();
		mockAxios(serviceConfig, 'get');

		const result = await fetchLeftThreadMessageHistory(serviceConfig, 't-1');

		expect(result.items).toEqual([]);
	});
});
