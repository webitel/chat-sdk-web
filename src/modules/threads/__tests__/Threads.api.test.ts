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
});
