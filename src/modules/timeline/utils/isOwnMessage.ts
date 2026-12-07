import type { ChatMessage } from '../types/ChatMessage.types';

/**
 * Sent by the caller: their member's message, or one this client is still
 * sending (not on the server yet, so it has no sender).
 */
export const isOwnMessage = (
	selfMemberId: string | undefined,
	message: ChatMessage,
) => {
	const senderId = message.sender?.id;
	return senderId !== undefined
		? senderId === selfMemberId
		: message.sendId !== undefined;
};
