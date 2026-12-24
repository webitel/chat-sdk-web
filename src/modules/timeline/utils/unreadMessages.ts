import type { ChatMessage } from '../types/ChatMessage.types';
import { isOwnMessage, type MessageOwnerContext } from './isOwnMessage';

/**
 * A message the caller has to read: from another member (`isOwnMessage`, the
 * rule delivery uses), not a system notice, not a tombstone.
 */
export const isIncomingMessage = (
	owner: MessageOwnerContext,
	message: ChatMessage,
) =>
	message.type !== 'system' &&
	!message.deleted &&
	!isOwnMessage(owner, message);

/**
 * The incoming messages after the read position `readUpToSeq`, oldest first.
 * Messages without a `seq` (still sending, never sent) are not on the server,
 * so never unread.
 */
export const findUnreadMessages = ({
	messages,
	owner,
	readUpToSeq,
}: {
	messages: readonly ChatMessage[];
	owner: MessageOwnerContext;
	readUpToSeq: number;
}) =>
	messages.filter(
		(message) =>
			message.seq !== undefined &&
			message.seq > readUpToSeq &&
			isIncomingMessage(owner, message),
	);
