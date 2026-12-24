import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createFakeSocketClient } from '../../socket/__tests__/helpers/fakeSocketClient';
import { ChatsSocketMessage } from '../../socket/enums/ChatsSocketMessage.enum';
import type { IThread } from '../../threads/types/Thread.types';
import { createThreadPreviews } from '../createThreadPreviews';
import { THREAD_PREVIEW_FIELDS } from '../state/threadPreviewsState';
import { peer, socketMessage, socketThread } from './helpers/fixtures';

/** a thread as `fetchThreads` returns it: newest message `seq`, unread count */
const thread = (
	id: string,
	{
		seq = 3,
		unreadCount = 2,
		members = [],
		channel,
		queue,
	}: {
		seq?: number;
		unreadCount?: number;
		members?: unknown[];
		channel?: unknown;
		queue?: unknown;
	} = {},
) =>
	({
		id,
		updatedAt: String(seq * 1000),
		unreadCount,
		members,
		channel,
		queue,
		lastMsg: {
			id: `${id}-m${seq}`,
			threadId: id,
			seq: String(seq),
			type: 1,
			body: `last of ${id}`,
			createdAt: String(seq * 1000),
		},
	}) as unknown as IThread;

/** whose thread it is and where it came from, as `fetchThreads` returns them */
const origin = {
	members: [
		{
			id: 'mem-1',
		},
	],
	channel: {
		name: 'Support bot',
		type: 'THREAD_CHANNEL_TYPE_TELEGRAM_BOT',
	},
	queue: {
		id: '7',
		name: 'Support',
	},
};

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
	it('takes the members, channel, queue, newest message, unread count and update time from fetched threads', () => {
		const { previews } = setup();

		previews.seed([
			thread('t-1', origin),
		]);

		expect(previews.getThread('t-1')).toEqual({
			threadId: 't-1',
			...origin,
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

	it('keeps the members, channel and queue of a thread through a live message', () => {
		const { previews, message } = setup();
		previews.seed([
			thread('t-1', origin),
		]);

		message('t-1', 4);

		expect(previews.getThread('t-1')).toMatchObject({
			...origin,
			lastMessage: {
				id: 't-1-m4',
			},
		});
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

		previews.applyRead('t-1', 2);
		expect(previews.getThread('t-1')?.unreadCount).toBe(2);
		await vi.advanceTimersByTimeAsync(1000);
		expect(threadsService.fetchThreads).toHaveBeenCalledWith({
			ids: [
				't-1',
			],
			size: 1,
			fields: [
				...THREAD_PREVIEW_FIELDS,
			],
		});
		expect(previews.getThread('t-1')?.unreadCount).toBe(1);

		previews.applyRead('t-1', 3);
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

	it('keeps the counters: fetched at start, again when a thread becomes unread or read', async () => {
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
			thread('t-1', {
				unreadCount: 0,
			}),
			thread('t-2'),
		]);

		// t-1 becomes unread: unreadChats may change, once per burst
		message('t-1', 4);
		message('t-1', 5);
		await vi.advanceTimersByTimeAsync(1000);
		expect(threadsService.fetchCounters).toHaveBeenCalledTimes(2);

		// more unread in threads already unread: the counters stay
		message('t-1', 6);
		message('t-2', 4);
		await vi.advanceTimersByTimeAsync(1000);
		expect(threadsService.fetchCounters).toHaveBeenCalledTimes(2);

		// read: t-1 no longer counts
		previews.applyRead('t-1');
		await vi.advanceTimersByTimeAsync(1000);
		expect(threadsService.fetchCounters).toHaveBeenCalledTimes(3);
		expect(threadsService.fetchThreads).not.toHaveBeenCalled();
	});

	it('orders the threads newest message first, the same array until the order changes', () => {
		const { previews, message } = setup();
		previews.seed([
			thread('t-1', {
				seq: 3,
			}),
			thread('t-2', {
				seq: 5,
			}),
		]);
		expect(previews.getSnapshot().order).toEqual([
			't-2',
			't-1',
		]);

		message('t-1', 6);
		const { order } = previews.getSnapshot();
		expect(order).toEqual([
			't-1',
			't-2',
		]);

		// a read moves nothing
		previews.applyRead('t-1');
		expect(previews.getSnapshot().order).toBe(order);
	});

	it('orders the threads by the sort option', () => {
		const previews = createThreadPreviews({
			socket: createFakeSocketClient(),
			sort: (a, b) => a.threadId.localeCompare(b.threadId),
			followPageVisibility: false,
		});
		previews.seed([
			thread('t-2', {
				seq: 1,
			}),
			thread('t-3', {
				seq: 9,
			}),
			thread('t-1', {
				seq: 5,
			}),
		]);

		expect(previews.getSnapshot().order).toEqual([
			't-1',
			't-2',
			't-3',
		]);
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
			fields: [
				...THREAD_PREVIEW_FIELDS,
			],
		});
	});

	it('adds a created thread, at its creation time, with nothing unread', () => {
		const { previews, socket } = setup();
		previews.seed([
			thread('t-1', {
				seq: 3,
			}),
		]);

		socket.emit(
			ChatsSocketMessage.ThreadCreated,
			socketThread('t-3', {
				createdAt: 9000,
			}),
		);

		expect(previews.getThread('t-3')).toEqual({
			threadId: 't-3',
			unreadCount: 0,
			updatedAt: 9000,
		});
		expect(previews.getSnapshot().order).toEqual([
			't-3',
			't-1',
		]);
	});

	it('fetches a created thread for its members, channel and queue', async () => {
		const { previews, socket, threadsService } = setup({
			refetched: [
				thread('t-3', {
					...origin,
					unreadCount: 0,
				}),
			],
		});

		socket.emit(ChatsSocketMessage.ThreadCreated, socketThread('t-3'));
		expect(previews.getThread('t-3')?.members).toBeUndefined();
		await vi.advanceTimersByTimeAsync(1000);

		expect(threadsService.fetchThreads).toHaveBeenCalledWith({
			ids: [
				't-3',
			],
			size: 1,
			fields: [
				...THREAD_PREVIEW_FIELDS,
			],
		});
		expect(previews.getThread('t-3')).toMatchObject(origin);
	});

	it('tells a channel and queue the server did not return from ones not fetched yet', async () => {
		const { previews, socket } = setup({
			refetched: [
				thread('t-3', {
					unreadCount: 0,
				}),
			],
		});

		socket.emit(ChatsSocketMessage.ThreadCreated, socketThread('t-3'));
		expect(previews.getThread('t-3')?.channel).toBeUndefined();
		expect(previews.getThread('t-3')?.queue).toBeUndefined();
		await vi.advanceTimersByTimeAsync(1000);

		expect(previews.getThread('t-3')?.channel).toBeNull();
		expect(previews.getThread('t-3')?.queue).toBeNull();
	});

	it('keeps what a live message showed when the thread it created is announced after it', () => {
		const { previews, socket, message } = setup();

		message('t-3', 1);
		const shown = previews.getThread('t-3');
		socket.emit(
			ChatsSocketMessage.ThreadCreated,
			socketThread('t-3', {
				createdAt: 500,
			}),
		);

		expect(previews.getThread('t-3')).toBe(shown);
		expect(shown?.lastMessage?.id).toBe('t-3-m1');
	});

	it('learns the caller in a created thread from its members', () => {
		const { previews, socket, message } = setup();
		socket.emit(
			ChatsSocketMessage.ThreadCreated,
			socketThread('t-3', {
				members: [
					{
						...peer('mem-me'),
						contact: {
							sub: 'sub-me',
							name: 'me',
						},
					},
				],
			}),
		);

		// the caller's own message by member id: not unread
		socket.emit(
			ChatsSocketMessage.ThreadMessage,
			socketMessage('t-3-m1', 1, {
				threadId: 't-3',
				sender: {
					...peer('mem-me'),
					contact: {
						sub: 'other',
						name: 'me',
					},
				},
			}),
		);
		expect(previews.getThread('t-3')?.unreadCount).toBe(0);
		message('t-3', 2);
		expect(previews.getThread('t-3')?.unreadCount).toBe(1);
	});

	it('adds a created thread and drops one the caller left', () => {
		const { previews, socket } = setup();

		socket.emit(ChatsSocketMessage.ThreadCreated, socketThread('t-3'));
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
		expect(left.getSnapshot().order).toEqual([]);
	});

	it('stops listening on dispose', () => {
		const { previews, socket } = setup();
		const listener = vi.fn();
		previews.subscribe(listener);

		previews.dispose();
		socket.emit(ChatsSocketMessage.ThreadCreated, socketThread('t-3'));

		expect(socket.listenerCount()).toBe(0);
		expect(listener).not.toHaveBeenCalled();
	});
});
