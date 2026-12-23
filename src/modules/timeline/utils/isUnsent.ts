import type { ChatMessage } from '../types/ChatMessage.types';

/**
 * A message the server never accepted: shown from the caller's own send and
 * still under its `sendId`, which the server's id replaces once the send is
 * confirmed. A message the server has (its own id, with or without `seq`
 * yet) is not unsent, even when it is `failed`: that one is retried with
 * `retryOf`, and discarding it locally would hide a message the server keeps.
 */
export const isUnsent = (message: ChatMessage): boolean =>
	message.sendId !== undefined && message.id === message.sendId;
