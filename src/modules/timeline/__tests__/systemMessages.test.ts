import { describe, expect, it } from 'vitest';

import type { ChatMessage } from '../types/ChatMessage.types';
import { ChatSystemMessageType, toMemberChange } from '../utils/systemMessages';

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
