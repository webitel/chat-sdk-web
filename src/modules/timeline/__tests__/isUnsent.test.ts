import { describe, expect, it } from 'vitest';

import type { ChatMessage } from '../types/ChatMessage.types';
import { isUnsent } from '../utils/isUnsent';

const message = (extra: Partial<ChatMessage>) =>
	({
		id: 'm-1',
		threadId: 't-1',
		type: 'text',
		body: 'hi',
		createdAt: 1,
		...extra,
	}) as ChatMessage;

describe('isUnsent', () => {
	it('is a send still under its sendId, sending or failed', () => {
		expect(
			isUnsent(
				message({
					id: 'local-1',
					sendId: 'local-1',
					status: 'sending',
				}),
			),
		).toBe(true);
		expect(
			isUnsent(
				message({
					id: 'local-1',
					sendId: 'local-1',
					status: 'failed',
				}),
			),
		).toBe(true);
	});

	it('is not a message the server has, even failed and before its seq', () => {
		expect(
			isUnsent(
				message({
					sendId: 'local-1',
					status: 'failed',
				}),
			),
		).toBe(false);
		expect(
			isUnsent(
				message({
					seq: 1,
					status: 'failed',
				}),
			),
		).toBe(false);
	});
});
