import { describe, expect, it } from 'vitest';

import type { ChatMessage } from '../types/ChatMessage.types';
import { getMessageAuthor } from '../utils/messageAuthor';
import { toChatMessage } from '../utils/toChatMessage';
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

const bot = {
	...peer('bot'),
	contact: {
		sub: 'sub-bot',
		name: 'Bot',
		isBot: true,
	},
};

describe('getMessageAuthor', () => {
	const state = {
		selfMemberId: 'me',
	};

	it('tells the caller, a bot and anyone else apart', () => {
		expect(
			getMessageAuthor(
				state,
				message({
					sender: peer('me'),
				}),
			),
		).toBe('self');
		expect(
			getMessageAuthor(
				state,
				message({
					sender: bot,
				}),
			),
		).toBe('bot');
		expect(getMessageAuthor(state, message())).toBe('member');
	});

	it('reads a system message as system, whoever it names as sender', () => {
		expect(
			getMessageAuthor(
				state,
				message({
					type: 'system',
					sender: peer('me'),
				}),
			),
		).toBe('system');
	});

	it('reads this client unsent message as self, even without the caller member id', () => {
		expect(
			getMessageAuthor(
				{},
				message({
					id: 'send-1',
					sendId: 'send-1',
					sender: undefined,
					status: 'sending',
				}),
			),
		).toBe('self');
		expect(
			getMessageAuthor(
				{},
				message({
					sender: peer('me'),
				}),
			),
		).toBe('member');
	});

	it('reads the caller by contact when the member id is not known, as a store of its own does', () => {
		expect(
			getMessageAuthor(
				{
					self: {
						sub: 'sub-me',
					},
				},
				message({
					sender: peer('me'),
				}),
			),
		).toBe('self');
		expect(
			getMessageAuthor(
				{
					self: {
						sub: 'sub-me',
					},
				},
				message(),
			),
		).toBe('member');
	});

	it('reads a REST system message of an unknown type code as system', () => {
		expect(
			getMessageAuthor(
				state,
				toChatMessage({
					id: 'm-9',
					threadId: 't-1',
					seq: '9',
					type: 0,
					body: '',
					createdAt: '1000',
					sender: peer('me'),
					system: {
						type: 'member_removed',
					},
				}),
			),
		).toBe('system');
	});
});
