import { describe, expect, it } from 'vitest';

import type { ChatMessage } from '../types/ChatMessage.types';
import { toMessageOwner } from '../utils/isOwnMessage';
import { getMessageDelivery } from '../utils/messageDelivery';
import { toReadStates } from '../utils/toReadStates';
import { peer } from './helpers/fixtures';
import {
	bot,
	client,
	colleague,
	operator,
	workspaceMessage,
} from './helpers/workspace';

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

	it("reads no positions for a merged thread's message: its seq counts there", () => {
		expect(
			getMessageDelivery(
				{
					selfMemberId: 'me',
					readStates: {
						ann: {
							deliveredUpToSeq: 9,
							readUpToSeq: 9,
						},
					},
				},
				message({
					threadId: 't-0',
					fromMergedThread: true,
				}),
			),
		).toEqual({
			mine: true,
			status: 'sent',
			readBy: [],
			deliveredTo: [],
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

describe('getMessageDelivery: readers count as delivered', () => {
	it('lists a member who read the message in deliveredTo, even when their delivered position lags', () => {
		const delivery = getMessageDelivery(
			{
				selfMemberId: 'me',
				readStates: {
					ann: {
						deliveredUpToSeq: 0,
						readUpToSeq: 9,
					},
				},
			},
			message(),
		);

		expect(delivery).toEqual({
			mine: true,
			status: 'read',
			readBy: [
				'ann',
			],
			deliveredTo: [
				'ann',
			],
		});
	});
});

describe("getMessageDelivery with the 'every-client' rule", () => {
	type ReadStateInput = {
		memberId?: string;
		member?: typeof client;
		readUpToSeq?: string;
		deliveredUpToSeq?: string;
	};
	type ThreadInput = {
		members?: (typeof client)[];
		readStates?: ReadStateInput[];
	};
	const thread = (extra: ThreadInput = {}) => ({
		members: [
			operator,
			client,
		],
		readStates: [] as ReadStateInput[],
		...extra,
	});

	/** the status of an operator's message, read from the thread as a closed chat's history does */
	const statusOf = (
		chatMessage: ChatMessage,
		chatThread: ReturnType<typeof thread>,
		selfMemberId = operator.id,
	) =>
		getMessageDelivery(
			{
				readStates: toReadStates(chatThread),
				...toMessageOwner({
					selfMemberId,
					members: chatThread.members,
				}),
			},
			chatMessage,
			{
				rule: 'every-client',
				thread: chatThread,
			},
		).status;

	const own = (seq: number | undefined) =>
		workspaceMessage({
			sender: operator,
			seq,
		});

	it('keeps sending and failed while this client sends a message', () => {
		const unsent = workspaceMessage({
			sender: undefined,
			seq: undefined,
			sendId: 'send-1',
		});
		expect(
			statusOf(
				{
					...unsent,
					status: 'sending',
				},
				thread(),
			),
		).toBe('sending');
		expect(
			statusOf(
				{
					...unsent,
					status: 'failed',
				},
				thread(),
			),
		).toBe('failed');
		expect(
			statusOf(
				{
					...own(4),
					status: 'failed',
				},
				thread(),
			),
		).toBe('failed');
	});

	it('follows the read states it is given over the thread as fetched', () => {
		const fetched = thread({
			readStates: [
				{
					memberId: client.id,
					readUpToSeq: '2',
				},
			],
		});
		expect(
			getMessageDelivery(
				{
					readStates: {
						[client.id]: {
							readUpToSeq: 5,
						},
					},
					selfMemberId: operator.id,
				},
				own(5),
				{
					rule: 'every-client',
					thread: fetched,
				},
			).status,
		).toBe('read');
	});

	it('is sent without any client read state, or without a seq', () => {
		expect(statusOf(own(5), thread())).toBe('sent');
		expect(
			statusOf(
				own(undefined),
				thread({
					readStates: [
						{
							memberId: client.id,
							readUpToSeq: '9',
						},
					],
				}),
			),
		).toBe('sent');
	});

	it('follows the client horizons, compared as numbers', () => {
		const t = thread({
			readStates: [
				{
					memberId: client.id,
					deliveredUpToSeq: '7',
					readUpToSeq: '5',
				},
			],
		});
		expect(statusOf(own(5), t)).toBe('read');
		expect(statusOf(own(6), t)).toBe('delivered');
		expect(statusOf(own(8), t)).toBe('sent');

		const nine = thread({
			readStates: [
				{
					memberId: client.id,
					deliveredUpToSeq: '9',
					readUpToSeq: '9',
				},
			],
		});
		expect(statusOf(own(10), nine)).toBe('sent');
		expect(statusOf(own(9), nine)).toBe('read');
	});

	it('ignores the contact-centre side’s own horizons', () => {
		const t = thread({
			members: [
				operator,
				colleague,
				client,
				bot,
			],
			readStates: [
				{
					memberId: colleague.id,
					readUpToSeq: '100',
				},
				{
					memberId: bot.id,
					readUpToSeq: '100',
				},
			],
		});
		expect(statusOf(own(3), t)).toBe('sent');
		// the default rule counts them
		expect(
			getMessageDelivery(
				{
					readStates: toReadStates(t),
					selfMemberId: operator.id,
				},
				own(3),
			).status,
		).toBe('read');
	});

	it('takes the lowest horizon over several clients', () => {
		const second = {
			id: 'm-client-2',
			contact: {
				name: 'Bob',
				type: 'viber',
			},
			role: 'ROLE_MEMBER' as const,
		};
		const t = thread({
			members: [
				operator,
				client,
				second,
			],
			readStates: [
				{
					memberId: client.id,
					readUpToSeq: '10',
				},
				{
					memberId: second.id,
					deliveredUpToSeq: '8',
					readUpToSeq: '4',
				},
			],
		});
		expect(statusOf(own(6), t)).toBe('delivered');
		expect(statusOf(own(9), t)).toBe('sent');
	});

	it('treats a client’s read horizon as delivered for that client', () => {
		const second = {
			id: 'm-client-2',
			contact: {
				name: 'Bob',
				type: 'viber',
			},
			role: 'ROLE_MEMBER' as const,
		};
		const t = thread({
			members: [
				operator,
				client,
				second,
			],
			readStates: [
				{
					memberId: client.id,
					deliveredUpToSeq: '10',
					readUpToSeq: '0',
				},
				{
					memberId: second.id,
					deliveredUpToSeq: '0',
					readUpToSeq: '10',
				},
			],
		});
		expect(statusOf(own(6), t)).toBe('delivered');
	});

	it('counts a client who left, by the member its read state carries', () => {
		const t = thread({
			members: [
				operator,
			],
			readStates: [
				{
					member: client,
					readUpToSeq: '3',
				},
			],
		});
		expect(statusOf(own(3), t)).toBe('read');
	});

	it('waits for a client the thread lists but who has no position yet', () => {
		const second = {
			id: 'm-client-2',
			contact: {
				name: 'Bob',
				type: 'viber',
			},
			role: 'ROLE_MEMBER' as const,
		};
		const t = thread({
			members: [
				operator,
				client,
				second,
			],
			readStates: [
				{
					memberId: client.id,
					deliveredUpToSeq: '10',
					readUpToSeq: '10',
				},
			],
		});
		expect(statusOf(own(5), t)).toBe('sent');
	});

	it('counts a member the thread does not know (joined after it was fetched) as a client', () => {
		const t = thread({
			readStates: [
				{
					memberId: client.id,
					deliveredUpToSeq: '10',
					readUpToSeq: '10',
				},
			],
		});
		const withNewcomer = (newcomer: {
			deliveredUpToSeq?: number;
			readUpToSeq?: number;
		}) =>
			getMessageDelivery(
				{
					readStates: {
						...toReadStates(t),
						'm-newcomer': newcomer,
					},
					selfMemberId: operator.id,
				},
				own(5),
				{
					rule: 'every-client',
					thread: t,
				},
			).status;

		expect(
			withNewcomer({
				deliveredUpToSeq: 0,
			}),
		).toBe('sent');
		expect(
			withNewcomer({
				deliveredUpToSeq: 5,
			}),
		).toBe('delivered');
		expect(
			withNewcomer({
				readUpToSeq: 5,
			}),
		).toBe('read');
	});

	it('leaves the sender and the caller out, even when listed as clients', () => {
		const t = thread({
			members: [
				operator,
				client,
			],
		});
		// a client's own message in the client's view: nobody else is a client
		expect(
			getMessageDelivery(
				{
					readStates: {
						[operator.id]: {
							readUpToSeq: 9,
						},
					},
					selfMemberId: client.id,
				},
				workspaceMessage({
					sender: client,
					seq: 5,
				}),
				{
					rule: 'every-client',
					thread: t,
				},
			).status,
		).toBe('sent');
	});

	it('keeps the same readBy / deliveredTo as the default rule', () => {
		const t = thread({
			members: [
				operator,
				colleague,
				client,
			],
			readStates: [
				{
					memberId: colleague.id,
					readUpToSeq: '9',
				},
				{
					memberId: client.id,
					deliveredUpToSeq: '9',
				},
			],
		});
		expect(
			getMessageDelivery(
				{
					readStates: toReadStates(t),
					selfMemberId: operator.id,
				},
				own(5),
				{
					rule: 'every-client',
					thread: t,
				},
			),
		).toEqual({
			mine: true,
			status: 'delivered',
			readBy: [
				colleague.id,
			],
			deliveredTo: [
				colleague.id,
				client.id,
			],
		});
	});

	describe('after the operator rejoined with a new member id', () => {
		const oldMember = {
			id: 'm-me-old',
			contact: {
				name: 'Dania',
				type: 'webitel',
				sub: '164',
				iss: 'webitel',
			},
			role: 'ROLE_MEMBER' as const,
		};
		const t = thread({
			members: [
				oldMember,
				client,
			],
			readStates: [
				{
					memberId: client.id,
					readUpToSeq: '5',
				},
			],
		});

		it('still reads their message as theirs, and its status', () => {
			const delivery = getMessageDelivery(
				{
					readStates: toReadStates(t),
					...toMessageOwner({
						selfMemberId: oldMember.id,
						members: t.members,
					}),
				},
				workspaceMessage({
					sender: {
						...oldMember,
						id: 'm-me-new',
					},
					seq: 3,
				}),
				{
					rule: 'every-client',
					thread: t,
				},
			);
			expect(delivery.mine).toBe(true);
			expect(delivery.status).toBe('read');
		});
	});
});
