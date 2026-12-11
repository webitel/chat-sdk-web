import { describe, expect, it } from 'vitest';

import type { ChatMessage } from '../types/ChatMessage.types';
import {
	ChatSystemMessageType,
	findNoticeMember,
	toMemberChange,
} from '../utils/systemMessages';
import {
	client,
	colleague,
	operator,
	workspaceMessage,
} from './helpers/workspace';

const system = (type: string, metadata: Record<string, unknown>) =>
	({
		id: 'm-1',
		threadId: 't-1',
		seq: 1,
		type: 'system',
		body: 'Member added',
		createdAt: 1000,
		system: {
			type,
			metadata,
		},
	}) as ChatMessage;

describe('toMemberChange', () => {
	it('reads who joined, from wire or camelCased keys', () => {
		const expected = {
			type: ChatSystemMessageType.MemberAdded,
			member: {
				id: 'mem-2',
				contactId: 'c-2',
				role: 'ROLE_MEMBER',
			},
		};

		expect(
			toMemberChange(
				system('member_added', {
					new_member_id: 'mem-2',
					new_member_contact_id: 'c-2',
					new_member_role: 'ROLE_MEMBER',
					thread_id: 't-1',
				}),
			),
		).toEqual(expected);
		expect(
			toMemberChange(
				system('member_added', {
					newMemberId: 'mem-2',
					newMemberContactId: 'c-2',
					newMemberRole: 'ROLE_MEMBER',
				}),
			),
		).toEqual(expected);
	});

	it('names members from the thread, by contact name or username', () => {
		const members = [
			{
				id: 'mem-4',
				contact: {
					name: 'Ann',
				},
			},
			{
				id: 'mem-1',
				contact: {
					name: '',
					username: 'bob',
				},
			},
		];

		expect(
			toMemberChange(
				system('transferred', {
					new_member_id: 'mem-4',
					transferred_member_id: 'mem-1',
				}),
				{
					members,
				},
			),
		).toEqual({
			type: ChatSystemMessageType.Transferred,
			member: {
				id: 'mem-4',
				name: 'Ann',
			},
			from: {
				id: 'mem-1',
				name: 'bob',
			},
		});
		// not in the members yet: no name, the id is still there
		expect(
			toMemberChange(
				system('member_added', {
					new_member_id: 'mem-9',
				}),
				{
					members,
				},
			),
		).toEqual({
			type: ChatSystemMessageType.MemberAdded,
			member: {
				id: 'mem-9',
			},
		});
	});

	it('reads who left, and who took a transferred thread from whom', () => {
		expect(
			toMemberChange(
				system('member_removed', {
					removedMemberId: 'mem-3',
					removedMemberContactId: 'c-3',
				}),
			),
		).toEqual({
			type: ChatSystemMessageType.MemberRemoved,
			member: {
				id: 'mem-3',
				contactId: 'c-3',
			},
		});
		expect(
			toMemberChange(
				system('transferred', {
					newMemberId: 'mem-4',
					newMemberContactId: 'c-4',
					transferredMemberId: 'mem-1',
					transferredMemberContactId: 'c-1',
				}),
			),
		).toEqual({
			type: ChatSystemMessageType.Transferred,
			member: {
				id: 'mem-4',
				contactId: 'c-4',
			},
			from: {
				id: 'mem-1',
				contactId: 'c-1',
			},
		});
	});

	it('is undefined for other messages', () => {
		expect(toMemberChange(system('bot_handover', {}))).toBeUndefined();
		expect(
			toMemberChange({
				...system('member_added', {}),
				system: undefined,
				type: 'text',
			}),
		).toBeUndefined();
	});
});

describe('findNoticeMember', () => {
	const members = [
		operator,
		colleague,
		client,
	];
	const notice = (
		type: string,
		metadata: Record<string, unknown> | undefined,
		sender: ChatMessage['sender'] = operator,
	) =>
		workspaceMessage({
			sender,
			system: {
				type,
				metadata,
			},
		});

	it('finds the member a membership change names, from either key spelling', () => {
		expect(
			findNoticeMember(
				notice('member_added', {
					newMemberId: colleague.id,
				}),
				{
					members,
				},
			),
		).toBe(colleague);
		expect(
			findNoticeMember(
				notice('member_removed', {
					removed_member_id: colleague.id,
				}),
				{
					members,
				},
			),
		).toBe(colleague);
	});

	it('names the member who took a transferred thread over, not the one who handed it over', () => {
		expect(
			findNoticeMember(
				notice('transferred', {
					new_member_id: colleague.id,
					transferred_member_id: operator.id,
				}),
				{
					members,
				},
			),
		).toBe(colleague);
	});

	it('does not credit the sender with a member the thread no longer lists', () => {
		expect(
			findNoticeMember(
				notice('member_removed', {
					removed_member_id: colleague.id,
				}),
				{
					members: [
						operator,
						client,
					],
				},
			),
		).toBeUndefined();
	});

	it('keeps the sender when they are the member named (left on their own)', () => {
		expect(
			findNoticeMember(
				notice(
					'member_removed',
					{
						removed_member_id: colleague.id,
					},
					colleague,
				),
				{
					members: [
						operator,
						client,
					],
				},
			),
		).toBe(colleague);
	});

	it('falls back to the sender for keys the backend does not write', () => {
		expect(
			findNoticeMember(
				notice('member_added', {
					actor_id: colleague.id,
					memberId: colleague.id,
				}),
				{
					members,
				},
			),
		).toBe(operator);
	});

	it('takes the sender of a custom notice as the thread lists them, else as the message carries them', () => {
		const listed = {
			...operator,
			contact: {
				...operator.contact,
				name: 'Alina T.',
			},
		};
		expect(
			findNoticeMember(notice('order_paid', undefined), {
				members: [
					listed,
				],
			}),
		).toBe(listed);
		expect(
			findNoticeMember(notice('member_removed', undefined, colleague), {
				members: [
					operator,
					client,
				],
			})?.contact?.name,
		).toBe('Oleh Bondar');
		expect(findNoticeMember(notice('order_paid', undefined))).toBe(operator);
	});

	it('names nobody for a notice without a sender or a known member', () => {
		expect(
			findNoticeMember(
				workspaceMessage({
					sender: undefined,
					system: {
						type: 'order_paid',
					},
				}),
				{
					members,
				},
			),
		).toBeUndefined();
	});
});
