import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeSocketClient } from '../../socket/__tests__/helpers/fakeSocketClient';
import { ChatsSocketMessage } from '../../socket/enums/ChatsSocketMessage.enum';
import type { IThread } from '../../threads/types/Thread.types';
import { createThreadPreviews } from '../createThreadPreviews';
import { peer, socketMessage } from './helpers/fixtures';

/** a thread as `fetchThreads` returns it: newest message `seq`, unread count */
const thread = (
	id: string,
	{
		seq = 3,
		unreadCount = 2,
		members = [],
	}: {
		seq?: number;
		unreadCount?: number;
		members?: unknown[];
	} = {},
) =>
	({
		id,
		updatedAt: String(seq * 1000),
		unreadCount,
		members,
		lastMsg: {
			id: `${id}-m${seq}`,
			threadId: id,
			seq: String(seq),
			type: 1,
			body: `last of ${id}`,
			createdAt: String(seq * 1000),
		},
	}) as unknown as IThread;

const setup = ({
	counters = false,
	refetched = [] as IThread[],
}: {
	counters?: boolean;
	refetched?: IThread[];
} = {}) => {
	const socket = createFakeSocketClient();
	const threadsService = {
		fetchThreads: vi.fn(async () => ({
			items: refetched,
		})),
		fetchCounters: vi.fn(async () => ({
			all: {
				total: 5,
				unreadChats: 1,
			},
		})),
	};
	const previews = createThreadPreviews({
		socket,
		self: {
			sub: 'sub-me',
		},
		threadsService,
		counters,
		followPageVisibility: false,
	});
	const message = (threadId: string, seq: number, from = 'mem-1') =>
		socket.emit(
			ChatsSocketMessage.ThreadMessage,
			socketMessage(`${threadId}-m${seq}`, seq, {
				threadId,
				sender: peer(from),
			}),
		);
	return {
		socket,
		threadsService,
		previews,
		message,
	};
};

beforeEach(() => {
	vi.useFakeTimers();
});

afterEach(() => {
	vi.useRealTimers();
});

describe('createThreadPreviews', () => {
	it('takes the newest message, unread count and update time from fetched threads', () => {
		const { previews } = setup();

		previews.seed([
			thread('t-1'),
		]);

		expect(previews.getThread('t-1')).toEqual({
			threadId: 't-1',
			lastMessage: expect.objectContaining({
				id: 't-1-m3',
				seq: 3,
				type: 'text',
				body: 'last of t-1',
			}),
			unreadCount: 2,
			updatedAt: 3000,
		});
	});

	it('moves a thread forward on a live message and counts it unread, not the caller own', () => {
		const { previews, message } = setup();
		previews.seed([
			thread('t-1'),
			thread('t-2'),
		]);
		const other = previews.getThread('t-2');

		message('t-1', 4);
		expect(previews.getThread('t-1')).toMatchObject({
			lastMessage: {
				id: 't-1-m4',
			},
			unreadCount: 3,
			updatedAt: 4000,
		});
		// only the changed thread gets a new object
		expect(previews.getThread('t-2')).toBe(other);

		message('t-1', 5, 'me');
		expect(previews.getThread('t-1')).toMatchObject({
			lastMessage: {
				id: 't-1-m5',
			},
			unreadCount: 3,
		});

		// a repeat or an older message changes nothing
		const before = previews.getThread('t-1');
		message('t-1', 5);
		message('t-1', 2);
		expect(previews.getThread('t-1')).toBe(before);
	});

	it('clears unread on a read that covers the newest message, and asks the server otherwise', async () => {
		const { previews, threadsService } = setup({
			refetched: [
				thread('t-1', {
					unreadCount: 1,
				}),
			],
		});
		previews.seed([
			thread('t-1'),
		]);

		previews.markRead('t-1', 2);
		expect(previews.getThread('t-1')?.unreadCount).toBe(2);
		await vi.advanceTimersByTimeAsync(1000);
		expect(threadsService.fetchThreads).toHaveBeenCalledWith({
			ids: [
				't-1',
			],
			size: 1,
		});
		expect(previews.getThread('t-1')?.unreadCount).toBe(1);

		previews.markRead('t-1', 3);
		expect(previews.getThread('t-1')?.unreadCount).toBe(0);
	});

	it('takes the caller read from another device from MessageStatus, not other members reads', () => {
		const { previews, socket } = setup();
		previews.seed([
			thread('t-1'),
		]);

		socket.emit(ChatsSocketMessage.MessageStatus, {
			threadId: 't-1',
			status: 'read',
			member: peer('mem-2'),
			upToSeq: 3,
			unreadCount: 0,
		});
		expect(previews.getThread('t-1')?.unreadCount).toBe(2);

		socket.emit(ChatsSocketMessage.MessageStatus, {
			threadId: 't-1',
			status: 'read',
			member: peer('me'),
			upToSeq: 2,
			unreadCount: 1,
		});
		expect(previews.getThread('t-1')?.unreadCount).toBe(1);
	});

	it('shows an edit or a deletion of the newest message only', () => {
		const { previews, socket } = setup();
		previews.seed([
			thread('t-1'),
		]);

		socket.emit(ChatsSocketMessage.MessageEdited, {
			id: 't-1-m3',
			threadId: 't-1',
			body: 'fixed',
			editedAt: 5000,
		});
		expect(previews.getThread('t-1')?.lastMessage).toMatchObject({
			body: 'fixed',
			editedAt: 5000,
		});

		const before = previews.getThread('t-1');
		socket.emit(ChatsSocketMessage.MessageDeleted, {
			id: 't-1-m1',
			threadId: 't-1',
			deletedAt: 6000,
		});
		expect(previews.getThread('t-1')).toBe(before);

		socket.emit(ChatsSocketMessage.MessageDeleted, {
			id: 't-1-m3',
			threadId: 't-1',
			deletedAt: 6000,
		});
		expect(previews.getThread('t-1')?.lastMessage).toMatchObject({
			deleted: true,
			deletedAt: 6000,
		});
	});

	it('fetches a thread first heard of live, keeping the live message if newer', async () => {
		const { previews, threadsService, message } = setup({
			refetched: [
				thread('t-9', {
					seq: 3,
					unreadCount: 4,
				}),
			],
		});

		message('t-9', 5);
		expect(previews.getThread('t-9')).toMatchObject({
			lastMessage: {
				id: 't-9-m5',
			},
			unreadCount: undefined,
		});

		await vi.advanceTimersByTimeAsync(1000);
		expect(threadsService.fetchThreads).toHaveBeenCalledTimes(1);
		expect(previews.getThread('t-9')).toMatchObject({
			lastMessage: {
				id: 't-9-m5',
			},
			unreadCount: 4,
		});
	});

	it('keeps the counters: fetched at start, again once changes settle', async () => {
		const { previews, threadsService, message } = setup({
			counters: true,
		});
		await vi.advanceTimersByTimeAsync(0);
		expect(previews.getSnapshot().counters).toEqual({
			all: {
				total: 5,
				unreadChats: 1,
			},
		});
		previews.seed([
			thread('t-1'),
		]);

		message('t-1', 4);
		message('t-1', 5);
		await vi.advanceTimersByTimeAsync(1000);
		expect(threadsService.fetchCounters).toHaveBeenCalledTimes(2);
	});

	it('re-fetches every held thread after a reconnect', async () => {
		const { previews, threadsService, socket } = setup();
		previews.seed([
			thread('t-1'),
			thread('t-2'),
		]);

		socket.reconnect();
		await vi.advanceTimersByTimeAsync(1000);

		expect(threadsService.fetchThreads).toHaveBeenCalledWith({
			ids: [
				't-1',
				't-2',
			],
			size: 2,
		});
	});

	it('adds a created thread and drops one the caller left', () => {
		const { previews, socket } = setup();

		socket.emit(ChatsSocketMessage.ThreadCreated, thread('t-3'));
		expect(previews.getThread('t-3')).toBeDefined();

		const left = createThreadPreviews({
			socket,
			self: {
				id: 'c-me',
			},
			followPageVisibility: false,
		});
		left.seed([
			thread('t-3'),
		]);
		socket.emit(ChatsSocketMessage.MemberLeft, {
			threadId: 't-3',
			contactId: 'c-me',
		});
		expect(left.getThread('t-3')).toBeUndefined();
	});

	it('stops listening on dispose', () => {
		const { previews, socket } = setup();
		const listener = vi.fn();
		previews.subscribe(listener);

		previews.dispose();
		socket.emit(ChatsSocketMessage.ThreadCreated, thread('t-3'));

		expect(socket.listenerCount()).toBe(0);
		expect(listener).not.toHaveBeenCalled();
	});
});
