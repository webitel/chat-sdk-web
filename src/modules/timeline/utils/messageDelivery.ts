import type { ChatMessage } from '../types/ChatMessage.types';
import type { ThreadTimelineState } from '../types/ThreadTimelineState.types';
import { type ChatSideMember, isContactCentreMember } from './contactCentre';
import { isOwnMessage, type MessageOwnerContext } from './isOwnMessage';

/**
 * Where a message is on its way, as a chat shows it: `sending` / `failed`
 * from this client, then `sent`, `delivered` once another member got it,
 * `read` once another member read it (or every client, with the
 * `'every-client'` rule).
 */
export type MessageDeliveryStatus =
	| 'sending'
	| 'failed'
	| 'sent'
	| 'delivered'
	| 'read';

export interface MessageDelivery {
	/** sent by the caller: their member's message, or one this client is sending */
	readonly mine: boolean;
	readonly status: MessageDeliveryStatus;
	/** member ids, sender and caller excluded, that read it: "read by 2 of 3" */
	readonly readBy: readonly string[];
	/**
	 * member ids, sender and caller excluded, that received it; a member who
	 * read it received it, even when their delivered position lags behind
	 */
	readonly deliveredTo: readonly string[];
}

/** A thread member as the `'every-client'` rule tells its side: with its id. */
export interface ChatDeliveryMember extends ChatSideMember {
	readonly id?: string;
}

/**
 * Which members' positions decide `status`.
 *
 * - `'any-member'` (the default): `delivered` / `read` once any member other
 *   than the sender and the caller got / read the message.
 * - `'every-client'`: a Webitel workspace rule, opt-in. Only clients count
 *   (not operators or bots: `isContactCentreMember`): `read` once every
 *   client read it, `delivered` once every client got or read it, `sent`
 *   while no client is known. A client without a position has not got it.
 *   `thread` tells clients apart: its `members`, and the `member` its
 *   `readStates` still carry for members who left. A member with a position
 *   that `thread` does not know (joined after it was fetched) counts as a
 *   client until the thread is fetched again.
 *
 * `readBy` / `deliveredTo` list the same members under either rule.
 */
export type MessageDeliveryOptions =
	| {
			readonly rule?: 'any-member';
	  }
	| {
			readonly rule: 'every-client';
			readonly thread: {
				readonly members?: readonly ChatDeliveryMember[];
				readonly readStates?: readonly {
					readonly member?: ChatDeliveryMember;
				}[];
			};
	  };

const NOBODY: readonly string[] = Object.freeze([]);

/**
 * The members `thread` knows of, by id: its `members`, and the `member` its
 * `readStates` still carry for members who left.
 */
const knownMembers = (
	thread: Extract<
		MessageDeliveryOptions,
		{
			rule: 'every-client';
		}
	>['thread'],
) => {
	const members = new Map<string, ChatDeliveryMember>();
	for (const { member } of thread.readStates ?? []) {
		if (member?.id) members.set(member.id, member);
	}
	for (const member of thread.members ?? []) {
		if (member.id) members.set(member.id, member);
	}
	return members;
};

/**
 * `status` under the `'every-client'` rule. The clients are the members
 * `known` that are not contact-centre, and any member with a position that
 * `known` does not have (one who joined after the thread was fetched): such a
 * member may be a client, so it is not left out. A client without a position
 * has not got the message. The sender and the caller (`excluded`) never count.
 */
const everyClientStatus = (
	known: ReadonlyMap<string, ChatDeliveryMember>,
	positioned: readonly string[],
	excluded: ReadonlySet<string | undefined>,
	readBy: readonly string[],
	deliveredTo: readonly string[],
): MessageDeliveryStatus => {
	const clients = new Set<string>();
	for (const [memberId, member] of known) {
		if (!excluded.has(memberId) && !isContactCentreMember(member)) {
			clients.add(memberId);
		}
	}
	for (const memberId of positioned) {
		if (!known.has(memberId)) clients.add(memberId);
	}
	if (!clients.size) return 'sent';
	const counted = [
		...clients,
	];
	if (counted.every((memberId) => readBy.includes(memberId))) return 'read';
	if (counted.every((memberId) => deliveredTo.includes(memberId))) {
		return 'delivered';
	}
	return 'sent';
};

/**
 * How far `message` got, from the read positions the timeline keeps. Pass a
 * timeline snapshot, or your own state with the caller's member id. Members
 * count for the message only up to its `seq`; the sender and the caller are
 * left out, so "read" means someone else read it. `options.rule` chooses
 * whose positions decide `status` (`MessageDeliveryOptions`).
 */
export function getMessageDelivery(
	{
		readStates,
		selfMemberId,
		self,
	}: Pick<ThreadTimelineState, 'readStates'> & MessageOwnerContext,
	message: ChatMessage,
	options: MessageDeliveryOptions = {},
): MessageDelivery {
	const senderId = message.sender?.id;
	const mine = isOwnMessage(
		{
			selfMemberId,
			self,
		},
		message,
	);
	if (message.status === 'sending' || message.status === 'failed') {
		return {
			mine,
			status: message.status,
			readBy: NOBODY,
			deliveredTo: NOBODY,
		};
	}
	const { seq } = message;
	if (seq === undefined) {
		return {
			mine,
			status: 'sent',
			readBy: NOBODY,
			deliveredTo: NOBODY,
		};
	}
	const others: string[] = [];
	const readBy: string[] = [];
	const deliveredTo: string[] = [];
	for (const [memberId, state] of Object.entries(readStates)) {
		if (memberId === senderId || memberId === selfMemberId) continue;
		others.push(memberId);
		const read = (state.readUpToSeq ?? 0) >= seq;
		if (read || (state.deliveredUpToSeq ?? 0) >= seq) {
			deliveredTo.push(memberId);
		}
		if (read) readBy.push(memberId);
	}
	let status: MessageDeliveryStatus;
	if (options.rule === 'every-client') {
		status = everyClientStatus(
			knownMembers(options.thread),
			others,
			new Set([
				senderId,
				selfMemberId,
			]),
			readBy,
			deliveredTo,
		);
	} else {
		status = readBy.length ? 'read' : deliveredTo.length ? 'delivered' : 'sent';
	}
	return {
		mine,
		status,
		readBy: readBy.length ? readBy : NOBODY,
		deliveredTo: deliveredTo.length ? deliveredTo : NOBODY,
	};
}
