import { describe, expect, it } from 'vitest';

import type { ChatMessage } from '../types/ChatMessage.types';
import { getMessageDelivery } from '../utils/messageDelivery';
import { peer } from './helpers/fixtures';

const message = (extra: Partial<ChatMessage> = {}) =>
	({
		id: 'm-5',
		threadId: 't-1',
		seq: 5,
		type: 'text',
		body: 'hi',
		createdAt: 1000,
		sender: peer('me'),
		...extra,
	}) as ChatMessage;

describe('getMessageDelivery', () => {
	it('reads sent, delivered and read from the other members, not the caller', () => {
		const at = (deliveredUpToSeq: number, readUpToSeq: number) => ({
			deliveredUpToSeq,
			readUpToSeq,
		});

		expect(
			getMessageDelivery(
				{
					selfMemberId: 'me',
					readStates: {
						me: at(9, 9),
						ann: at(4, 4),
					},
				},
				message(),
			),
		).toEqual({
			mine: true,
			status: 'sent',
			readBy: [],
			deliveredTo: [],
		});
		expect(
			getMessageDelivery(
				{
					selfMemberId: 'me',
					readStates: {
						ann: at(5, 4),
						bob: at(6, 6),
					},
				},
				message(),
			),
		).toEqual({
			mine: true,
			status: 'read',
			readBy: [
				'bob',
			],
			deliveredTo: [
				'ann',
				'bob',
			],
		});
	});

	it("leaves out the sender of someone else's message", () => {
		const delivery = getMessageDelivery(
			{
				selfMemberId: 'me',
				readStates: {
					ann: {
						readUpToSeq: 9,
					},
					me: {
						readUpToSeq: 9,
					},
				},
			},
			message({
				sender: peer('ann'),
			}),
		);

		expect(delivery).toMatchObject({
			mine: false,
			status: 'sent',
			readBy: [],
		});
	});

	it('an unsent message is mine and keeps its sending / failed status', () => {
		const unsent = message({
			sender: undefined,
			seq: undefined,
			sendId: 'local-1',
			status: 'failed',
		});

		expect(
			getMessageDelivery(
				{
					readStates: {},
				},
				unsent,
			),
		).toMatchObject({
			mine: true,
			status: 'failed',
		});
		expect(
			getMessageDelivery(
				{
					readStates: {},
				},
				{
					...unsent,
					status: 'sent',
				},
			).status,
		).toBe('sent');
	});
});
