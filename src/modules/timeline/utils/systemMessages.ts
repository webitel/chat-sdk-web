import camelCase from 'lodash/camelCase';
import mapKeys from 'lodash/mapKeys';

import type { SocketContactModel } from '../../socket/types/models/SocketContactModel.types';
import type { ChatMessage } from '../types/ChatMessage.types';
import { omitUndefined } from './omitUndefined';

/**
 * `system.type` of the messages im-thread-service writes when membership
 * changes. They are stored in history and arrive live as `ThreadMessage`.
 */
export const ChatSystemMessageType = {
	MemberAdded: 'member_added',
	MemberRemoved: 'member_removed',
	Transferred: 'transferred',
} as const;

export type ChatSystemMessageType =
	(typeof ChatSystemMessageType)[keyof typeof ChatSystemMessageType];

/** A member's contact, as a thread member or a message `sender` has it. */
export interface ChatNamedContact {
	readonly name?: string;
	readonly username?: string;
}

/**
 * A thread member a system message names. The metadata itself has ids only;
 * `contact` and `name` come from the `members` given to `toMemberChange`, or
 * from the message `sender` when the sender is that member.
 */
export interface ChatSystemMember<
	Contact extends ChatNamedContact = ChatNamedContact,
> {
	/** the member id (`IThreadMember.id`) */
	readonly id?: string;
	readonly contactId?: string;
	readonly role?: string;
	/** the contact's name (or username) */
	readonly name?: string;
	/** the member's contact, for an avatar or a name */
	readonly contact?: Contact;
}

/** A member as the thread lists them (`IThreadMember`): enough to name one. */
export interface ChatNamedMember<
	Contact extends ChatNamedContact = ChatNamedContact,
> {
	readonly id?: string;
	readonly contact?: Contact;
}

/**
 * Who joined or left, from a membership system message. Who did it is the
 * message's `sender`, when there is one.
 */
export type ChatMemberChange<
	Contact extends ChatNamedContact = ChatNamedContact,
> =
	| {
			readonly type: typeof ChatSystemMessageType.MemberAdded;
			readonly member: ChatSystemMember<Contact>;
	  }
	| {
			readonly type: typeof ChatSystemMessageType.MemberRemoved;
			readonly member: ChatSystemMember<Contact>;
	  }
	| {
			readonly type: typeof ChatSystemMessageType.Transferred;
			/** who took the thread over */
			readonly member: ChatSystemMember<Contact>;
			/** who handed it over and left */
			readonly from: ChatSystemMember<Contact>;
	  };

/**
 * The metadata with camelCased keys. Both wires send them as
 * im-thread-service wrote them (snake_case); an app's own store may hold them
 * camelCased. Either is read.
 *
 * `{ new_member_id: 'mem-2' }` → `{ newMemberId: 'mem-2' }`
 */
const camelKeys = (metadata: Readonly<Record<string, unknown>>) =>
	mapKeys(metadata, (_value, key) => camelCase(key));

/** a set value as a string; unset, `null` and `''` are none */
const asString = (value: unknown) =>
	value === undefined || value === null || value === ''
		? undefined
		: String(value);

/** the contact type `toMemberChange` returns: the members' or the sender's */
type MemberContact<Member extends ChatNamedMember> =
	| NonNullable<Member['contact']>
	| SocketContactModel;

/**
 * The contact of the member `id`: from `members`, else from the message
 * `sender` when the sender is that member (one who left on their own). Never
 * the sender's for another member: whoever made the change is not who it is
 * about.
 */
const findContact = <Member extends ChatNamedMember>({
	id,
	members,
	sender,
}: {
	id: string | undefined;
	members: readonly Member[];
	sender: ChatMessage['sender'];
}): MemberContact<Member> | undefined => {
	if (!id) return undefined;
	const member = members.find((member) => member.id === id);
	if (member) return member.contact;
	return sender?.id === id ? sender.contact : undefined;
};

/**
 * The member a system message names under a key prefix, with its contact
 * and name (`findContact`).
 *
 * `{ newMemberId: 'mem-2', newMemberContactId: 'c-2', newMemberRole: 'ROLE_MEMBER' }`
 * with `'newMember'` and Ann as `mem-2` in `members`
 * → `{ id: 'mem-2', contactId: 'c-2', role: 'ROLE_MEMBER', name: 'Ann', contact: { name: 'Ann' } }`
 */
const readMember = <Member extends ChatNamedMember>({
	metadata,
	prefix,
	members,
	sender,
}: {
	metadata: Readonly<Record<string, unknown>>;
	prefix: 'newMember' | 'removedMember' | 'transferredMember';
	members: readonly Member[];
	sender: ChatMessage['sender'];
}): ChatSystemMember<MemberContact<Member>> => {
	const id = asString(metadata[`${prefix}Id`]);
	const contact = findContact({
		id,
		members,
		sender,
	});
	return omitUndefined({
		id,
		contactId: asString(metadata[`${prefix}ContactId`]),
		role: asString(metadata[`${prefix}Role`]),
		name: contact?.name || contact?.username || undefined,
		contact,
	});
};

/**
 * The membership change a system message records, or `undefined` for any
 * other message (for those, the message `sender` is who the notice is
 * about). Pass the thread's `members` to have each member's `contact` and
 * `name` for "Ann joined"; a member the thread does not list has them only
 * when they are the `sender` (left on their own), else once the thread is
 * fetched again (just joined).
 */
export const toMemberChange = <
	Member extends ChatNamedMember = ChatNamedMember,
>(
	message: ChatMessage,
	{
		members = [],
	}: {
		members?: readonly Member[];
	} = {},
): ChatMemberChange<MemberContact<Member>> | undefined => {
	const metadata = camelKeys(message.system?.metadata ?? {});
	const source = {
		metadata,
		members,
		sender: message.sender,
	};
	switch (message.system?.type) {
		case ChatSystemMessageType.MemberAdded:
			return {
				type: ChatSystemMessageType.MemberAdded,
				member: readMember({
					...source,
					prefix: 'newMember',
				}),
			};
		case ChatSystemMessageType.MemberRemoved:
			return {
				type: ChatSystemMessageType.MemberRemoved,
				member: readMember({
					...source,
					prefix: 'removedMember',
				}),
			};
		case ChatSystemMessageType.Transferred:
			return {
				type: ChatSystemMessageType.Transferred,
				member: readMember({
					...source,
					prefix: 'newMember',
				}),
				from: readMember({
					...source,
					prefix: 'transferredMember',
				}),
			};
		default:
			return undefined;
	}
};
