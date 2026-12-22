import type { ChatMessage } from '../types/ChatMessage.types';

/** messages on their way (sending, just sent) have no position yet: last */
const positionOf = ({ seq, failedAfterSeq }: ChatMessage) =>
	seq ?? failedAfterSeq ?? Number.POSITIVE_INFINITY;

/**
 * Oldest first by `seq`; a failed message right after the one it failed
 * after, messages on their way last. `createdAt` orders only unsent messages
 * among themselves: it is this client's clock, `seq` is the server's.
 */
export const compareMessages = (a: ChatMessage, b: ChatMessage) => {
	const [positionA, positionB] = [
		positionOf(a),
		positionOf(b),
	];
	if (positionA !== positionB) return positionA - positionB;
	if (a.seq !== undefined) return -1;
	if (b.seq !== undefined) return 1;
	return a.createdAt - b.createdAt;
};

/**
 * `message`, which has just failed, held at its place in `messages`: newer
 * ones go below it. One with a `seq` has its place already, and a repeated
 * failure (one per member) keeps the first.
 */
export const keepFailedPlace = ({
	message,
	messages,
}: {
	message: ChatMessage;
	messages: readonly ChatMessage[];
}): ChatMessage => {
	if (message.seq !== undefined) return message;
	if (message.failedAfterSeq !== undefined) return message;
	return {
		...message,
		failedAfterSeq: messages.findLast(({ seq }) => seq !== undefined)?.seq,
	};
};
