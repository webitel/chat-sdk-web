import { describe, expect, it } from 'vitest';
import {
	mockAxios,
	testServiceConfig,
} from '../../shared/__tests__/helpers/restTestUtils';
import { getThreadsService } from '../api/Threads.api';

describe('getThreadsService', () => {
	it('sends tag filters to GET /v1/threads in snake_case', async () => {
		const serviceConfig = testServiceConfig();
		const get = mockAxios(serviceConfig, 'get', {
			items: [],
		});

		await getThreadsService(serviceConfig).getThreadsList({
			tags: [
				'snoozed',
			],
			excludeTags: [
				'snoozed',
			],
		});

		expect(get).toHaveBeenCalledWith('/v1/threads', {
			params: {
				tags: [
					'snoozed',
				],
				exclude_tags: [
					'snoozed',
				],
			},
		});
	});

	it('keeps tag names and ids as given, converting only keys and field names', async () => {
		const serviceConfig = testServiceConfig();
		const get = mockAxios(serviceConfig, 'get', {
			items: [],
		});

		await getThreadsService(serviceConfig).getThreadsList({
			tags: [
				'vipCustomer',
			],
			excludeTags: [
				'doNotDisturb',
			],
			ids: [
				'thrAbC',
			],
			contactIds: [
				'cntXyZ',
			],
			types: [
				'DIRECT',
			],
			fields: [
				'lastMsg',
				'unreadCount',
			],
		});

		expect(get).toHaveBeenCalledWith('/v1/threads', {
			params: {
				tags: [
					'vipCustomer',
				],
				exclude_tags: [
					'doNotDisturb',
				],
				ids: [
					'thrAbC',
				],
				contact_ids: [
					'cntXyZ',
				],
				types: [
					'DIRECT',
				],
				fields: [
					'last_msg',
					'unread_count',
				],
			},
		});
	});

	it('sends the page cursor as dotted params and hands the next one back', async () => {
		const serviceConfig = testServiceConfig();
		const get = mockAxios(serviceConfig, 'get', {
			items: [],
			next: true,
			next_cursor: {
				id: 'thr-2',
				value: 'msg-9',
			},
		});

		const result = await getThreadsService(serviceConfig).getThreadsList({
			sort: '-last_msg_at',
			cursorId: 'thr-1',
			cursorValue: 'msg-5',
		});

		expect(get).toHaveBeenCalledWith('/v1/threads', {
			params: {
				sort: '-last_msg_at',
				'cursor.id': 'thr-1',
				'cursor.value': 'msg-5',
			},
		});
		expect(result.nextCursor).toEqual({
			id: 'thr-2',
			value: 'msg-9',
		});
	});
});
