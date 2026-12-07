import type { ChatMessage } from '../types/ChatMessage.types';
import type { ThreadTimelineState } from '../types/ThreadTimelineState.types';

/**
 * Where a message is on its way, as a chat shows it: `sending` / `failed`
 * from this client, then `sent`, `delivered` once another member got it,
 * `read` once another member read it.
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
	/** member ids, sender and caller excluded, that received it (readers included) */
	readonly deliveredTo: readonly string[];
}

const NOBODY: readonly string[] = Object.freeze([]);

/**
 * How far `message` got, from the read positions the timeline keeps. Pass a
 * timeline snapshot, or your own state with the caller's member id. Members
 * count for the message only up to its `seq`; the sender and the caller are
 * left out, so "read" means someone else read it.
 */
export function getMessageDelivery(
	{
		readStates,
		selfMemberId,
	}: Pick<ThreadTimelineState, 'readStates'> & {
		selfMemberId?: string;
	},
	message: ChatMessage,
): MessageDelivery {
	const senderId = message.sender?.id;
	const mine =
		senderId !== undefined
			? senderId === selfMemberId
			: // not on the server yet: only this client's own sends have no sender
				message.sendId !== undefined;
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
	const readBy: string[] = [];
	const deliveredTo: string[] = [];
	for (const [memberId, state] of Object.entries(readStates)) {
		if (memberId === senderId || memberId === selfMemberId) continue;
		if ((state.deliveredUpToSeq ?? 0) >= seq) deliveredTo.push(memberId);
		if ((state.readUpToSeq ?? 0) >= seq) readBy.push(memberId);
	}
	return {
		mine,
		status: readBy.length ? 'read' : deliveredTo.length ? 'delivered' : 'sent',
		readBy: readBy.length ? readBy : NOBODY,
		deliveredTo: deliveredTo.length ? deliveredTo : NOBODY,
	};
}
