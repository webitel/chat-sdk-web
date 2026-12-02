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
});
