import type { ChatMessage } from '../types/ChatMessage.types';

/** messages on their way (sending, just sent) have no position yet: last */
const positionOf = ({ seq, failedAfterSeq }: ChatMessage) =>
	seq ?? failedAfterSeq ?? Number.POSITIVE_INFINITY;

const byId = (a: ChatMessage, b: ChatMessage) =>
	a.id < b.id ? -1 : Number(a.id > b.id);

/**
 * Messages not on the server yet, in their order: a failed one by the `seq`
 * it failed after, messages on their way last. `createdAt` orders them among
 * themselves: it is this client's clock, `seq` is the server's.
 */
const byPosition = (a: ChatMessage, b: ChatMessage) =>
	positionOf(a) - positionOf(b) || a.createdAt - b.createdAt;

/**
 * `messages` in the order they show. The ones on the server go by `id`, as the
 * server orders history (ids are UUIDv7, so in time order): `seq` counts in a
 * message's own thread, and threads merged into one each have their own. A
 * failed message goes before the first of this thread's messages after the
 * one it failed after; messages on their way last.
 */
export const sortMessages = (messages: readonly ChatMessage[]) => {
	const sent = messages.filter(({ seq }) => seq !== undefined).sort(byId);
	const unsent = messages
		.filter(({ seq }) => seq === undefined)
		.sort(byPosition);

	const shown: ChatMessage[] = [];
	let nextUnsent = 0;
	for (const message of sent) {
		// a merged thread's seq counts there: no place of this thread to keep
		if (!message.originThreadId) {
			while (
				nextUnsent < unsent.length &&
				positionOf(unsent[nextUnsent]) < positionOf(message)
			) {
				shown.push(unsent[nextUnsent]);
				nextUnsent += 1;
			}
		}
		shown.push(message);
	}
	return [
		...shown,
		...unsent.slice(nextUnsent),
	];
};

/**
 * This thread's own message with the highest `seq`, which read and delivery
 * positions count by: not a merged one, and not the last one shown, since
 * `id` order can differ from `seq` order within a burst.
 */
export const newestOwnMessage = (messages: readonly ChatMessage[]) => {
	let newest: ChatMessage | undefined;
	for (const message of messages) {
		if (message.seq === undefined || message.originThreadId) continue;
		if (newest === undefined || message.seq > (newest.seq ?? 0)) {
			newest = message;
		}
	}
	return newest;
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
		failedAfterSeq: newestOwnMessage(messages)?.seq,
	};
};
