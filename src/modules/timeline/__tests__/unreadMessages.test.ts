import { describe, expect, it } from 'vitest';

import type { ChatMessage } from '../types/ChatMessage.types';
import { findUnreadMessages, isIncomingMessage } from '../utils/unreadMessages';
import { peer } from './helpers/fixtures';

const message = (extra: Partial<ChatMessage> = {}) =>
	({
		id: 'm-5',
		threadId: 't-1',
		seq: 5,
		type: 'text',
		body: 'hi',
		createdAt: 1000,
		sender: peer('ann'),
		...extra,
	}) as ChatMessage;

const owner = {
	selfMemberId: 'me',
};

describe('isIncomingMessage', () => {
	it("is another member's message", () => {
		expect(isIncomingMessage(owner, message())).toBe(true);
	});

	it('is not the caller’s, a system notice or a tombstone', () => {
		expect(
			isIncomingMessage(
				owner,
				message({
					sender: peer('me'),
				}),
			),
		).toBe(false);
		expect(
			isIncomingMessage(
				owner,
				message({
					type: 'system',
				}),
			),
		).toBe(false);
		expect(
			isIncomingMessage(
				owner,
				message({
					deleted: true,
				}),
			),
		).toBe(false);
	});

	it('is not a message this client is sending', () => {
		expect(
			isIncomingMessage(
				owner,
				message({
					sender: undefined,
					seq: undefined,
					sendId: 'local-1',
					status: 'sending',
				}),
			),
		).toBe(false);
	});
});

describe('findUnreadMessages', () => {
	it('keeps the incoming messages after the read position, oldest first', () => {
		const messages = [
			message({
				id: 'm-1',
				seq: 1,
			}),
			message({
				id: 'm-2',
				seq: 2,
				sender: peer('me'),
			}),
			message({
				id: 'm-3',
				seq: 3,
			}),
			message({
				id: 'm-4',
				seq: 4,
			}),
		];

		expect(
			findUnreadMessages({
				messages,
				owner,
				readUpToSeq: 1,
			}).map(({ id }) => id),
		).toEqual([
			'm-3',
			'm-4',
		]);
	});
});
