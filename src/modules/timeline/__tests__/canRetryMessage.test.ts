import { describe, expect, it } from 'vitest';

import type { MessageModel } from '../../messages/types/Message.types';
import type {
	ChatMessage,
	ChatMessageStatus,
	ChatMessageType,
} from '../types/ChatMessage.types';
import { canRetryMessage } from '../utils/canRetryMessage';
import { toChatMessage } from '../utils/toChatMessage';
import { toRetrySend } from '../utils/toPendingMessage';

const message = (
	type: ChatMessageType,
	status?: ChatMessageStatus,
): ChatMessage => ({
	id: 'm-1',
	threadId: 't-1',
	seq: 1,
	type,
	body: 'hi',
	createdAt: 1000,
	...(status && {
		status,
	}),
});

const retryableTypes: ChatMessageType[] = [
	'text',
	'image',
	'document',
	'location',
	'contact',
];

const otherTypes: ChatMessageType[] = [
	'interactive',
	'system',
	'unknown',
];

describe('canRetryMessage', () => {
	it.each(retryableTypes)('accepts a failed %s message', (type) => {
		expect(canRetryMessage(message(type, 'failed'))).toBe(true);
	});

	it.each(otherTypes)('rejects a failed %s message', (type) => {
		expect(canRetryMessage(message(type, 'failed'))).toBe(false);
	});

	it.each<ChatMessageStatus | undefined>([
		undefined,
		'sending',
		'sent',
	])('rejects a text message with status %s', (status) => {
		expect(canRetryMessage(message('text', status))).toBe(false);
	});

	it('rejects a deleted message the server could not deliver', () => {
		const deleted = toChatMessage({
			id: 'm-1',
			threadId: 't-1',
			type: 1,
			body: '',
			seq: '1',
			createdAt: '1000',
			deleted: true,
			failures: [
				{
					error: {
						code: 'recipient_unavailable',
					},
				},
			],
		} as MessageModel);
		expect(canRetryMessage(deleted)).toBe(false);
	});

	it('agrees with the mapping retry sends, for every type', () => {
		for (const type of [
			...retryableTypes,
			...otherTypes,
		]) {
			const failed = message(type, 'failed');
			const mapped = (() => {
				try {
					toRetrySend(failed);
					return true;
				} catch {
					return false;
				}
			})();
			expect(canRetryMessage(failed), type).toBe(mapped);
		}
	});
});
