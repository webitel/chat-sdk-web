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

type DeliveryThread = Extract<
	MessageDeliveryOptions,
	{
		rule: 'every-client';
	}
>['thread'];

/** The positions of the members other than the sender and the caller. */
interface DeliveryPositions {
	/** every member with a position */
	readonly others: readonly string[];
	readonly readBy: readonly string[];
	readonly deliveredTo: readonly string[];
}

/** a list, or the shared empty one */
const orNobody = (memberIds: readonly string[]) =>
	memberIds.length ? memberIds : NOBODY;

/**
 * The status of a message the read positions cannot place: `sending` /
 * `failed` from this client, `sent` without a `seq`. `undefined` for a
 * message the positions decide.
 */
const pendingStatus = ({
	status,
	seq,
}: ChatMessage): MessageDeliveryStatus | undefined => {
	if (status === 'sending' || status === 'failed') return status;
	return seq === undefined ? 'sent' : undefined;
};

/**
 * Who of the members with a position, `excluded` left out, got and read the
 * message at `seq`. A member who read it got it, even when their delivered
 * position lags behind.
 */
const collectPositions = ({
	readStates,
	seq,
	excluded,
}: {
	readStates: ThreadTimelineState['readStates'];
	seq: number;
	excluded: ReadonlySet<string | undefined>;
}): DeliveryPositions => {
	const others: string[] = [];
	const readBy: string[] = [];
	const deliveredTo: string[] = [];
	for (const [memberId, state] of Object.entries(readStates)) {
		if (excluded.has(memberId)) continue;
		others.push(memberId);
		const read = (state.readUpToSeq ?? 0) >= seq;
		if (read || (state.deliveredUpToSeq ?? 0) >= seq) {
			deliveredTo.push(memberId);
		}
		if (read) readBy.push(memberId);
	}
	return {
		others,
		readBy,
		deliveredTo,
	};
};

/** `status` under the `'any-member'` rule: anyone other got / read it. */
const anyMemberStatus = ({
	readBy,
	deliveredTo,
}: Pick<DeliveryPositions, 'readBy' | 'deliveredTo'>): MessageDeliveryStatus =>
	readBy.length ? 'read' : deliveredTo.length ? 'delivered' : 'sent';

/**
 * The members `thread` knows of, by id: its `members`, and the `member` its
 * `readStates` still carry for members who left.
 */
const knownMembers = (thread: DeliveryThread) => {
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
 * The clients the `'every-client'` rule waits for: the members `known` that
 * are not contact-centre, and any member with a position (`positioned`) that
 * `known` does not have (one who joined after the thread was fetched): such a
 * member may be a client, so it is not left out. The sender and the caller
 * (`excluded`) are never clients.
 */
const findClients = ({
	known,
	positioned,
	excluded,
}: {
	known: ReadonlyMap<string, ChatDeliveryMember>;
	positioned: readonly string[];
	excluded: ReadonlySet<string | undefined>;
}): ReadonlySet<string> => {
	const clients = new Set<string>();
	for (const [memberId, member] of known) {
		if (!excluded.has(memberId) && !isContactCentreMember(member)) {
			clients.add(memberId);
		}
	}
	for (const memberId of positioned) {
		if (!known.has(memberId)) clients.add(memberId);
	}
	return clients;
};

/**
 * `status` under the `'every-client'` rule: `read` once every client read
 * the message, `delivered` once every client got it, else `sent` (also with
 * no client at all). A client without a position has not got it.
 */
const everyClientStatus = ({
	clients,
	readBy,
	deliveredTo,
}: {
	clients: ReadonlySet<string>;
} & Pick<
	DeliveryPositions,
	'readBy' | 'deliveredTo'
>): MessageDeliveryStatus => {
	if (!clients.size) return 'sent';
	const all = (memberIds: readonly string[]) =>
		[
			...clients,
		].every((memberId) => memberIds.includes(memberId));
	if (all(readBy)) return 'read';
	if (all(deliveredTo)) return 'delivered';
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
	const mine = isOwnMessage(
		{
			selfMemberId,
			self,
		},
		message,
	);
	const { seq } = message;
	const pending = pendingStatus(message);
	// a merged thread's seq counts there, not against this thread's positions
	if (pending || seq === undefined || message.fromMergedThread) {
		return {
			mine,
			status: pending ?? 'sent',
			readBy: NOBODY,
			deliveredTo: NOBODY,
		};
	}
	const excluded = new Set([
		message.sender?.id,
		selfMemberId,
	]);
	const { others, readBy, deliveredTo } = collectPositions({
		readStates,
		seq,
		excluded,
	});
	const status =
		options.rule === 'every-client'
			? everyClientStatus({
					clients: findClients({
						known: knownMembers(options.thread),
						positioned: others,
						excluded,
					}),
					readBy,
					deliveredTo,
				})
			: anyMemberStatus({
					readBy,
					deliveredTo,
				});
	return {
		mine,
		status,
		readBy: orNobody(readBy),
		deliveredTo: orNobody(deliveredTo),
	};
}
