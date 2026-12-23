import type { ThreadTimelineSelf } from '../createThreadTimeline';
import type { ChatMessage } from '../types/ChatMessage.types';
import { isSelfPeer } from './findSelfMemberId';
import { omitUndefined } from './omitUndefined';

/** Who the caller is, as far as telling their messages apart needs. */
export interface MessageOwnerContext {
	/** the caller's member id in the message's thread (a timeline snapshot has it) */
	readonly selfMemberId?: string;
	/** the caller's contact, for a thread whose members are not known */
	readonly self?: ThreadTimelineSelf;
}

/**
 * Sent by the caller: by their member id there or their contact, or one this
 * client is still sending (not on the server yet, so it has no sender). The
 * one rule `getMessageDelivery`, `getMessageAuthor` and the thread previews
 * share.
 */
export const isOwnMessage = (
	owner: MessageOwnerContext,
	message: ChatMessage,
) =>
	message.sender
		? isSelfPeer(message.sender, owner)
		: message.sendId !== undefined;

/** A thread member as far as finding the caller's contact needs. */
export interface ChatOwnerMember {
	readonly id?: string;
	readonly contact?: {
		readonly sub?: string;
		readonly iss?: string;
	};
}

/**
 * The owner context for a caller known by member id, with their contact
 * (`sub` + `iss`) taken from the thread's `members`.
 *
 * Member ids are per membership: a member removed and added again gets a new
 * id, while an app (and so `selfMemberId`) may still hold the old one. The
 * contact stays the same, so messages from the new membership still read as
 * the caller's. `''` is no member id.
 *
 * `{ selfMemberId: 'mem-1', members: [{ id: 'mem-1', contact: { sub: '164', iss: 'webitel' } }] }`
 * → `{ selfMemberId: 'mem-1', self: { sub: '164', iss: 'webitel' } }`
 */
export const toMessageOwner = ({
	selfMemberId,
	members,
}: {
	selfMemberId?: string;
	members?: readonly ChatOwnerMember[];
}): MessageOwnerContext => {
	const memberId = selfMemberId || undefined;
	const contact = memberId
		? members?.find((member) => member.id === memberId)?.contact
		: undefined;
	return omitUndefined({
		selfMemberId: memberId,
		self: contact?.sub
			? {
					sub: contact.sub,
					iss: contact.iss,
				}
			: undefined,
	});
};
