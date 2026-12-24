import type { ChatMessage } from '../types/ChatMessage.types';

/** messages on their way (sending, just sent) have no position yet: last */
const positionOf = ({ seq, failedAfterSeq }: ChatMessage) =>
	seq ?? failedAfterSeq ?? Number.POSITIVE_INFINITY;

/**
 * Oldest first by `seq`; a failed message right after the one it failed
 * after, messages on their way last. `createdAt` orders only unsent messages
 * among themselves: it is this client's clock, `seq` is the server's.
 */
const compareMessages = (a: ChatMessage, b: ChatMessage) => {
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
 * `messages` in the order they show: `compareMessages`. With a merged thread's
 * messages, the ones on the server go by `id` instead, as the server orders
 * that history: their `seq` counts in their own thread (ids are UUIDv7, so in
 * time order). A failed one still goes before the next message of this thread.
 */
export const sortMessages = (messages: readonly ChatMessage[]) => {
	const ordered = [
		...messages,
	].sort(compareMessages);
	if (!messages.some(({ fromMergedThread }) => fromMergedThread)) {
		return ordered;
	}
	const unsent = ordered.filter(({ seq }) => seq === undefined);
	const sent = ordered
		.filter(({ seq }) => seq !== undefined)
		.sort((a, b) => (a.id < b.id ? -1 : Number(a.id > b.id)));
	const placed: ChatMessage[] = [];
	for (const message of sent) {
		while (
			!message.fromMergedThread &&
			unsent.length &&
			positionOf(unsent[0]) < positionOf(message)
		) {
			placed.push(...unsent.splice(0, 1));
		}
		placed.push(message);
	}
	return [
		...placed,
		...unsent,
	];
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
		failedAfterSeq: messages.findLast(
			({ seq, fromMergedThread }) => seq !== undefined && !fromMergedThread,
		)?.seq,
	};
};
