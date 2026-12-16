import type { ChatMessage } from '../types/ChatMessage.types';

const OBJECT_URL_SCHEME = 'blob:';

/**
 * An object url for a file a send uploads, so its message shows the file
 * before the server has it (ADR 13). None where the runtime has no
 * `URL.createObjectURL` (jsdom, some SSR runtimes): the file shows by name.
 */
export const createPendingObjectUrl = (file: Blob): string | undefined =>
	typeof URL.createObjectURL === 'function'
		? URL.createObjectURL(file)
		: undefined;

/** the object urls (`blob:`) a message's images and documents show */
export const objectUrlsOf = (message: ChatMessage): string[] =>
	[
		...(message.images ?? []),
		...(message.documents ?? []),
	]
		.map(({ url }) => url)
		.filter((url): url is string => !!url?.startsWith(OBJECT_URL_SCHEME));

/**
 * The object urls a timeline made for the files it sends, each revoked once:
 * when no message shown has it any more (its server copy replaced it, it was
 * discarded, its send was aborted), or on dispose. A failed send keeps its
 * own, to show until it is retried or discarded.
 */
export const createPendingObjectUrls = () => {
	const owned = new Set<string>();

	const revoke = (url: string) => {
		owned.delete(url);
		URL.revokeObjectURL(url);
	};

	return {
		/** owns the object urls of a message the timeline shows as sending */
		track: (message: ChatMessage) => {
			for (const url of objectUrlsOf(message)) owned.add(url);
		},
		/** revokes those `messages` no longer show */
		release: (messages: readonly ChatMessage[]) => {
			if (!owned.size) return;
			const shown = new Set(messages.flatMap(objectUrlsOf));
			for (const url of owned) {
				if (!shown.has(url)) revoke(url);
			}
		},
		/** revokes every one still owned */
		releaseAll: () => {
			for (const url of owned) revoke(url);
		},
	};
};
