import type { ChatMessage } from '../types/ChatMessage.types';
import { isOwnMessage, type MessageOwnerContext } from './isOwnMessage';

/**
 * Who a message is from, as a chat tells bubbles apart:
 *
 * - `system`: written by the server (a member joined, left, the chat was
 *   handed over), not by a member;
 * - `self`: the caller's own;
 * - `bot`: another member that is a bot;
 * - `member`: anyone else.
 *
 * The names are the app's to give: in a site widget `self` is the client and
 * `member` the operator; in an operator's workspace it is the other way round.
 */
export type MessageAuthor = 'system' | 'self' | 'bot' | 'member';

/**
 * Who `message` is from. Pass a timeline snapshot (it carries
 * `selfMemberId` when the timeline has `self`), or `{ selfMemberId }` /
 * `{ self }` (the caller's contact) from your own state; without either,
 * nothing reads as `self` except this client's unsent messages.
 */
export function getMessageAuthor(
	owner: MessageOwnerContext,
	message: ChatMessage,
): MessageAuthor {
	if (message.type === 'system') return 'system';
	if (isOwnMessage(owner, message)) return 'self';
	if (message.sender?.contact?.isBot) return 'bot';
	return 'member';
}
