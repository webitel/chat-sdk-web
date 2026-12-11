import { describe, expect, it } from 'vitest';

import { toMessageOwner } from '../utils/isOwnMessage';
import { getMessageAuthor } from '../utils/messageAuthor';
import { client, workspaceMessage } from './helpers/workspace';

// A re-joined operator gets a new member id, while the app (and so
// selfMemberId) may still hold the old one; their contact is the stable identity.
const oldMember = {
	id: 'm-me-old',
	contact: {
		name: 'Dania',
		type: 'webitel',
		sub: '164',
		iss: 'webitel',
	},
};
const newMember = {
	...oldMember,
	id: 'm-me-new',
};
const members = [
	oldMember,
	client,
];

describe('toMessageOwner', () => {
	it('adds the contact of the member with that id', () => {
		expect(
			toMessageOwner({
				selfMemberId: oldMember.id,
				members,
			}),
		).toEqual({
			selfMemberId: oldMember.id,
			self: {
				sub: '164',
				iss: 'webitel',
			},
		});
	});

	it('keeps only the member id when the members do not have it, or its contact has no sub', () => {
		expect(
			toMessageOwner({
				selfMemberId: 'm-unknown',
				members,
			}),
		).toEqual({
			selfMemberId: 'm-unknown',
		});
		expect(
			toMessageOwner({
				selfMemberId: client.id,
				members,
			}),
		).toEqual({
			selfMemberId: client.id,
		});
		expect(
			toMessageOwner({
				selfMemberId: oldMember.id,
			}),
		).toEqual({
			selfMemberId: oldMember.id,
		});
	});

	it('reads an empty member id as none', () => {
		expect(
			toMessageOwner({
				selfMemberId: '',
				members,
			}),
		).toEqual({});
	});

	describe('after the caller rejoined with a new member id', () => {
		const owner = toMessageOwner({
			selfMemberId: oldMember.id,
			members,
		});

		it('still reads their messages as their own', () => {
			expect(
				getMessageAuthor(
					owner,
					workspaceMessage({
						sender: {
							...newMember,
							role: 'ROLE_MEMBER',
						},
					}),
				),
			).toBe('self');
		});

		it('does not claim another operator’s message', () => {
			expect(
				getMessageAuthor(
					owner,
					workspaceMessage({
						sender: {
							id: 'm-other',
							contact: {
								name: 'Ola',
								type: 'webitel',
								sub: '289',
								iss: 'webitel',
							},
							role: 'ROLE_MEMBER',
						},
					}),
				),
			).toBe('member');
		});

		it('does not match the same subject from another issuer', () => {
			expect(
				getMessageAuthor(
					owner,
					workspaceMessage({
						sender: {
							id: 'm-x',
							contact: {
								name: 'Dania',
								type: 'telegram',
								sub: '164',
								iss: 'telegram',
							},
							role: 'ROLE_MEMBER',
						},
					}),
				),
			).toBe('member');
		});
	});
});
