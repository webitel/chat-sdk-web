import { describe, expect, it } from 'vitest';
import type { IThread } from '../../threads/types/Thread.types';
import {
	changesUnreadChats,
	compareByLastMessage,
	sortThreadIds,
	toThreadPreview,
	withLiveMessage,
} from '../state/threadPreviewsState';
import type { ChatMessage } from '../types/ChatMessage.types';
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

	describe('the message a row shows (DES-729)', () => {
		const SYSTEM = 4;
		const TEXT = 1;
		const restMessage = (id: string, type: number) => ({
			id,
			type,
			seq: '1',
			createdAt: '1000',
			text: id,
		});
		const thread = (fields: Partial<IThread>) =>
			({
				id: 't-1',
				...fields,
			}) as IThread & {
				id: string;
			};

		it('takes the last content message over the last message', () => {
			const row = toThreadPreview(
				thread({
					lastMsg: restMessage('joined', SYSTEM),
					lastContentMsg: restMessage('hello', TEXT),
				}),
			);

			expect(row.lastMessage?.id).toBe('hello');
		});

		it('shows the last message without a last content message, unless it is a system one', () => {
			const text = toThreadPreview(
				thread({
					lastMsg: restMessage('hello', TEXT),
				}),
			);
			const system = toThreadPreview(
				thread({
					lastMsg: restMessage('joined', SYSTEM),
				}),
			);

			expect(text.lastMessage?.id).toBe('hello');
			expect(system.lastMessage).toBeUndefined();
		});

		it('keeps the message shown and the unread count when a live system message comes', () => {
			const shown = {
				id: 'hello',
				seq: 1,
				createdAt: 1000,
				type: 'text',
			} as ChatMessage;
			const system = {
				id: 'joined',
				seq: 2,
				createdAt: 2000,
				type: 'system',
			} as ChatMessage;

			const row = withLiveMessage(
				't-1',
				{
					threadId: 't-1',
					lastMessage: shown,
					unreadCount: 0,
					updatedAt: 1000,
				},
				system,
				false,
			);

			expect(row?.lastMessage).toBe(shown);
			expect(row?.unreadCount).toBe(0);
			expect(row?.updatedAt).toBe(2000);
		});
	});
});
