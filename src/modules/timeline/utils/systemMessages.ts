import camelCase from 'lodash/camelCase';
import mapKeys from 'lodash/mapKeys';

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

/** A thread member a system message names. */
export interface ChatSystemMember {
	/** the member id (`IThreadMember.id`) */
	readonly id?: string;
	readonly contactId?: string;
	readonly role?: string;
	/**
	 * The contact's name (or username), when the `members` given to
	 * `toMemberChange` have this member; the metadata itself has ids only.
	 */
	readonly name?: string;
}

/** A member as the thread lists them (`IThreadMember`): enough to name one. */
export interface ChatNamedMember {
	readonly id?: string;
	readonly contact?: {
		readonly name?: string;
		readonly username?: string;
	};
}

/**
 * Who joined or left, from a membership system message. Who did it is the
 * message's `sender`, when there is one.
 */
export type ChatMemberChange =
	| {
			readonly type: typeof ChatSystemMessageType.MemberAdded;
			readonly member: ChatSystemMember;
	  }
	| {
			readonly type: typeof ChatSystemMessageType.MemberRemoved;
			readonly member: ChatSystemMember;
	  }
	| {
			readonly type: typeof ChatSystemMessageType.Transferred;
			/** who took the thread over */
			readonly member: ChatSystemMember;
			/** who handed it over and left */
			readonly from: ChatSystemMember;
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

/**
 * The member a system message names under a key prefix, named from
 * `members` when they have them.
 *
 * `{ newMemberId: 'mem-2', newMemberContactId: 'c-2', newMemberRole: 'ROLE_MEMBER' }`
 * with `'newMember'` and Ann as `mem-2` in `members`
 * → `{ id: 'mem-2', contactId: 'c-2', role: 'ROLE_MEMBER', name: 'Ann' }`
 */
const readMember = (
	metadata: Readonly<Record<string, unknown>>,
	prefix: 'newMember' | 'removedMember' | 'transferredMember',
	members: readonly ChatNamedMember[],
): ChatSystemMember => {
	const id = asString(metadata[`${prefix}Id`]);
	const contact = id
		? members.find((member) => member.id === id)?.contact
		: undefined;
	return omitUndefined({
		id,
		contactId: asString(metadata[`${prefix}ContactId`]),
		role: asString(metadata[`${prefix}Role`]),
		name: contact?.name || contact?.username || undefined,
	});
};

/**
 * The membership change a system message records, or `undefined` for any
 * other message. Pass the thread's `members` to have each member's `name`
 * for "Ann joined"; a member who just joined is named once the thread is
 * fetched again.
 */
export const toMemberChange = (
	message: ChatMessage,
	{
		members = [],
	}: {
		members?: readonly ChatNamedMember[];
	} = {},
): ChatMemberChange | undefined => {
	const metadata = camelKeys(message.system?.metadata ?? {});
	switch (message.system?.type) {
		case ChatSystemMessageType.MemberAdded:
			return {
				type: ChatSystemMessageType.MemberAdded,
				member: readMember(metadata, 'newMember', members),
			};
		case ChatSystemMessageType.MemberRemoved:
			return {
				type: ChatSystemMessageType.MemberRemoved,
				member: readMember(metadata, 'removedMember', members),
			};
		case ChatSystemMessageType.Transferred:
			return {
				type: ChatSystemMessageType.Transferred,
				member: readMember(metadata, 'newMember', members),
				from: readMember(metadata, 'transferredMember', members),
			};
		default:
			return undefined;
	}
};
