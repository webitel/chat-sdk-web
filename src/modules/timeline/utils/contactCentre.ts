/**
 * `contact.type` of a Webitel user (an operator, a supervisor): someone who
 * speaks for the contact centre, not a client.
 *
 * Not confirmed by the backend for the IM services: carried over from the
 * workspace's earlier chat, where `member.type === 'webitel'` marked an
 * operator. The question is open in WS-218; this is the one place to change it.
 */
export const CONTACT_CENTRE_CONTACT_TYPE = 'webitel';

/** A thread member as far as telling its side needs: a message `sender`, a thread member. */
export interface ChatSideMember {
	readonly contact?: {
		readonly type?: string;
		readonly isBot?: boolean;
	};
}

/**
 * Whether a member speaks for the contact centre: a Webitel user
 * (`CONTACT_CENTRE_CONTACT_TYPE`) or a bot. Everyone else, and an unknown
 * member, is a client.
 *
 * A Webitel workspace rule: a site widget or another integrator's app has no
 * use for it.
 */
export const isContactCentreMember = (
	member: ChatSideMember | undefined,
): boolean =>
	member?.contact?.type === CONTACT_CENTRE_CONTACT_TYPE ||
	member?.contact?.isBot === true;

/**
 * A thread with no client in it: every member speaks for the contact centre,
 * as in a chat between colleagues. A thread whose members are not known
 * (none, or not given) is not taken for one.
 */
export const isInternalThread = (
	members: readonly ChatSideMember[] | undefined,
): boolean =>
	!!members?.length && members.every((member) => isContactCentreMember(member));
