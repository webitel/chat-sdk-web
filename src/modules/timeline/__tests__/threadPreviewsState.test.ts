import { describe, expect, it } from 'vitest';

import {
	changesUnreadChats,
	compareByLastMessage,
	sortThreadIds,
} from '../state/threadPreviewsState';
import type { ThreadPreview } from '../types/ThreadPreviews.types';

const preview = (
	threadId: string,
	{
		messageAt,
		updatedAt,
	}: {
		messageAt?: number;
		updatedAt?: number;
	},
) =>
	({
		threadId,
		updatedAt,
		...(messageAt !== undefined && {
			lastMessage: {
				id: `${threadId}-m`,
				createdAt: messageAt,
			},
		}),
	}) as ThreadPreview;

describe('threadPreviewsState', () => {
	it('sorts newest message first, a thread without messages by its update time', () => {
		const byThread = {
			a: preview('a', {
				messageAt: 1000,
				updatedAt: 9000,
			}),
			b: preview('b', {
				messageAt: 3000,
			}),
			c: preview('c', {
				updatedAt: 2000,
			}),
		};

		expect(sortThreadIds(byThread, compareByLastMessage, [])).toEqual([
			'b',
			'c',
			'a',
		]);
	});

	it('keeps ties in their previous place and the previous array when nothing moved', () => {
		const byThread = {
			a: preview('a', {
				messageAt: 1000,
			}),
			b: preview('b', {
				messageAt: 1000,
			}),
		};
		const previous = [
			'b',
			'a',
		];

		expect(sortThreadIds(byThread, compareByLastMessage, previous)).toBe(
			previous,
		);
		expect(
			sortThreadIds(
				{
					a: byThread.a,
				},
				compareByLastMessage,
				previous,
			),
		).toEqual([
			'a',
		]);
	});

	it('tells when an unread change can move the unread chats counter', () => {
		expect(changesUnreadChats(0, 1)).toBe(true);
		expect(changesUnreadChats(3, 0)).toBe(true);
		expect(changesUnreadChats(undefined, 1)).toBe(true);
		expect(changesUnreadChats(1, 2)).toBe(false);
		expect(changesUnreadChats(0, 0)).toBe(false);
	});
});
