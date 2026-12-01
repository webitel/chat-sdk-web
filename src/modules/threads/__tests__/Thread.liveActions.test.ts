import { afterEach, describe, expect, it, vi } from 'vitest';

import { createServiceConfig } from '../../configs';
import { createThread } from '../classes/Thread.class';
import type { ThreadModel } from '../types/Thread.types';

const serviceConfig = createServiceConfig({
	baseUrl: 'https://example.test',
	accessToken: 'token',
});

const thread = createThread(
	{
		id: 't-1',
	} as ThreadModel,
	{
		serviceConfig,
	},
);

afterEach(() => {
	vi.restoreAllMocks();
});

describe('thread typing and read', () => {
	it('sendTyping posts to its own thread', async () => {
		const post = vi
			.spyOn(serviceConfig.axiosInstance, 'post')
			.mockResolvedValue({
				data: {},
			});

		await thread.sendTyping({
			timeoutMs: 3000,
		});

		expect(post).toHaveBeenCalledWith('/v1/threads/t-1/typing', {
			timeout_ms: 3000,
		});
	});

	it('markRead reads its own thread up to a seq or a message', async () => {
		const post = vi
			.spyOn(serviceConfig.axiosInstance, 'post')
			.mockResolvedValue({
				data: {},
			});

		await thread.markRead({
			upToSeq: '10',
		});
		await thread.markRead({
			id: 'm-9',
		});

		expect(post).toHaveBeenNthCalledWith(1, '/v1/threads/t-1/read', {
			up_to_seq: '10',
		});
		expect(post).toHaveBeenNthCalledWith(2, '/v1/threads/t-1/read', {
			id: 'm-9',
		});
	});
});
