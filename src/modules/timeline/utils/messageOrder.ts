import maxBy from 'lodash/maxBy';

import type { ChatMessage } from '../types/ChatMessage.types';

/** messages on their way (sending, just sent) have no position yet: last */
const positionOf = ({ seq, failedAfterSeq }: ChatMessage) =>
	seq ?? failedAfterSeq ?? Number.POSITIVE_INFINITY;

const byId = (a: ChatMessage, b: ChatMessage) =>
	a.id < b.id ? -1 : Number(a.id > b.id);

/** Unsent messages: a failed one by the `seq` it failed after, ones on their way last. */
const byPosition = (a: ChatMessage, b: ChatMessage) =>
	positionOf(a) - positionOf(b) || a.createdAt - b.createdAt;

/**
 * `messages` in the order they show: by `id`, as the server orders history
 * (UUIDv7, so by time). Not by `seq`: threads merged into one each have their
 * own. A failed message stays where it failed.
 */
export const sortMessages = (messages: readonly ChatMessage[]) => {
	const sent = messages.filter(({ seq }) => seq !== undefined).sort(byId);
	const unsent = messages
		.filter(({ seq }) => seq === undefined)
		.sort(byPosition);

	const shown: ChatMessage[] = [];
	let nextUnsent = 0;
	for (const message of sent) {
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
 * This thread's message with the highest `seq`, not a merged one. It may not be
 * the last one shown: `id` and `seq` order can differ within a burst.
 */
export const newestOwnMessage = (messages: readonly ChatMessage[]) =>
	maxBy(
		messages.filter(({ originThreadId }) => !originThreadId),
		'seq',
	);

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
