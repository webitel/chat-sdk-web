import { describe, expect, it } from 'vitest';
import {
	mockAxios,
	testServiceConfig,
} from '../../shared/__tests__/helpers/restTestUtils';
import { createThread } from '../classes/Thread.class';
import type { ThreadModel } from '../types/Thread.types';

const serviceConfig = testServiceConfig();

const thread = createThread(
	{
		id: 't-1',
	} as ThreadModel,
	{
		serviceConfig,
	},
);

describe('thread typing and read', () => {
	it('sendTyping posts to its own thread', async () => {
		const post = mockAxios(serviceConfig, 'post');

		await thread.sendTyping({
			timeoutMs: 3000,
		});

		expect(post).toHaveBeenCalledWith('/v1/threads/t-1/typing', {
			timeout_ms: 3000,
		});
	});

	it('markRead reads its own thread up to a seq or a message', async () => {
		const post = mockAxios(serviceConfig, 'post');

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
