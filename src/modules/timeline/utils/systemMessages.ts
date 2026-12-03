import type { ChatMessage } from '../types/ChatMessage.types';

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

const toCamel = (key: string) =>
	key.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());

/** a metadata value under its wire name or camelCased: the wires differ in what they convert */
const readString = (
	metadata: Readonly<Record<string, unknown>>,
	key: string,
): string | undefined => {
	const value = metadata[key] ?? metadata[toCamel(key)];
	return value === undefined || value === null || value === ''
		? undefined
		: String(value);
};

const readMember = (
	metadata: Readonly<Record<string, unknown>>,
	prefix: string,
): ChatSystemMember => {
	const member = {
		id: readString(metadata, `${prefix}_id`),
		contactId: readString(metadata, `${prefix}_contact_id`),
		role: readString(metadata, `${prefix}_role`),
	};
	return Object.fromEntries(
		Object.entries(member).filter(([, value]) => value !== undefined),
	);
};

/**
 * The membership change a system message records, or `undefined` for any
 * other message. Render it as "Ann joined" by finding `member.id` in the
 * thread's `members` (refetch the thread when the member is new to you).
 */
export const toMemberChange = (
	message: ChatMessage,
): ChatMemberChange | undefined => {
	const metadata = message.system?.metadata ?? {};
	switch (message.system?.type) {
		case ChatSystemMessageType.MemberAdded:
			return {
				type: ChatSystemMessageType.MemberAdded,
				member: readMember(metadata, 'new_member'),
			};
		case ChatSystemMessageType.MemberRemoved:
			return {
				type: ChatSystemMessageType.MemberRemoved,
				member: readMember(metadata, 'removed_member'),
			};
		case ChatSystemMessageType.Transferred:
			return {
				type: ChatSystemMessageType.Transferred,
				member: readMember(metadata, 'new_member'),
				from: readMember(metadata, 'transferred_member'),
			};
		default:
			return undefined;
	}
};
