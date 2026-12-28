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
	const placed: ChatMessage[] = [];
	for (const message of sent) {
		while (
			!message.originThreadId &&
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

/** the highest `seq` of this thread's own messages, not of merged ones */
export const newestOwnSeq = (messages: readonly ChatMessage[]) => {
	let newest: number | undefined;
	for (const { seq, originThreadId } of messages) {
		if (seq === undefined || originThreadId) continue;
		if (newest === undefined || seq > newest) newest = seq;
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
		failedAfterSeq: newestOwnSeq(messages),
	};
};
