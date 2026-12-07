import type { ThreadTimelineSelf } from '../createThreadTimeline';
import type { ChatMessage } from '../types/ChatMessage.types';
import { isSelfPeer } from './findSelfMemberId';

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
