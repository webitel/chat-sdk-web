import type { ChatMessage, ChatMessageType } from '../types/ChatMessage.types';

/**
 * The message types a timeline sends, and so can send again: `toRetrySend`
 * maps exactly these, and `canRetryMessage` reads the same list.
 */
const retryableMessageTypes = [
	'text',
	'image',
	'document',
	'location',
	'contact',
] as const satisfies readonly ChatMessageType[];

export type RetryableMessageType = (typeof retryableMessageTypes)[number];

const retryableTypeSet = new Set<string>(retryableMessageTypes);

/** whether a timeline knows how to send a message of `type` again */
export const isRetryableType = (
	type: ChatMessageType,
): type is RetryableMessageType => retryableTypeSet.has(type);

/**
 * Whether `timeline.retry` accepts the message: it is `failed` and of a type
 * the timeline sends (text, image, document, location, contact; not
 * interactive or system). A deleted message is never `failed`.
 *
 * It does not say whose message it is: the server can fail any member's
 * message, and `timeline.retry` does not check. Combine it with
 * `getMessageDelivery(…).mine` to offer Retry on the caller's own only.
 * A message the server never got (still under its `sendId`) is retried by
 * the timeline that sent it.
 */
export const canRetryMessage = (
	message: Pick<ChatMessage, 'status' | 'type'>,
): boolean => message.status === 'failed' && isRetryableType(message.type);
