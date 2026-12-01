import { describe, expect, it, vi } from 'vitest';

import { createServiceConfig } from '../../configs';
import { createUpdatesService } from '../updatesService';

describe('fetchUpdates', () => {
	it('posts the cursor to POST /v1/updates and camelCases the diff', async () => {
		const serviceConfig = createServiceConfig({
			baseUrl: 'https://example.test',
			accessToken: 'token',
		});
		const post = vi
			.spyOn(serviceConfig.axiosInstance, 'post')
			.mockResolvedValue({
				data: {
					cursor: 'c-2',
					threads: [
						{
							thread_id: 't-1',
							deleted_message_ids: [
								'm-1',
							],
						},
					],
				},
			});

		const result = await createUpdatesService(serviceConfig).fetchUpdates({
			cursor: 'c-1',
		});

		expect(post).toHaveBeenCalledWith('/v1/updates', {
			cursor: 'c-1',
		});
		expect(result).toEqual({
			cursor: 'c-2',
			threads: [
				{
					threadId: 't-1',
					deletedMessageIds: [
						'm-1',
					],
				},
			],
		});
	});
});
