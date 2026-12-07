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

/** A thread member a system message names: ids only, look the name up in the thread's members. */
export interface ChatSystemMember {
	/** the member id (`IThreadMember.id`) */
	readonly id?: string;
	readonly contactId?: string;
	readonly role?: string;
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
 * The metadata with camelCased keys: REST camelCases them, the socket sends
 * them as im-thread-service wrote them.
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
 * The member a system message names under a key prefix.
 *
 * `{ newMemberId: 'mem-2', newMemberContactId: 'c-2', newMemberRole: 'ROLE_MEMBER' }`
 * with `'newMember'` → `{ id: 'mem-2', contactId: 'c-2', role: 'ROLE_MEMBER' }`
 */
const readMember = (
	metadata: Readonly<Record<string, unknown>>,
	prefix: 'newMember' | 'removedMember' | 'transferredMember',
): ChatSystemMember =>
	omitUndefined({
		id: asString(metadata[`${prefix}Id`]),
		contactId: asString(metadata[`${prefix}ContactId`]),
		role: asString(metadata[`${prefix}Role`]),
	});

/**
 * The membership change a system message records, or `undefined` for any
 * other message. Render it as "Ann joined" by finding `member.id` in the
 * thread's `members` (refetch the thread when the member is new to you).
 */
export const toMemberChange = (
	message: ChatMessage,
): ChatMemberChange | undefined => {
	const metadata = camelKeys(message.system?.metadata ?? {});
	switch (message.system?.type) {
		case ChatSystemMessageType.MemberAdded:
			return {
				type: ChatSystemMessageType.MemberAdded,
				member: readMember(metadata, 'newMember'),
			};
		case ChatSystemMessageType.MemberRemoved:
			return {
				type: ChatSystemMessageType.MemberRemoved,
				member: readMember(metadata, 'removedMember'),
			};
		case ChatSystemMessageType.Transferred:
			return {
				type: ChatSystemMessageType.Transferred,
				member: readMember(metadata, 'newMember'),
				from: readMember(metadata, 'transferredMember'),
			};
		default:
			return undefined;
	}
};
