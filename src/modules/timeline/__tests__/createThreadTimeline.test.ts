import { afterEach, describe, expect, it, vi } from 'vitest';

import { createServiceConfig } from '../../configs';
import type {
	MessageHistorySearchResult,
	MessageModel,
} from '../../messages/types/Message.types';
import type { IChatsSocketClientEventSubscriber } from '../../socket/classes/ChatsSocketClient';
import { ChatsSocketMessage } from '../../socket/enums/ChatsSocketMessage.enum';
import type { ChatsSocketReconnectedPayload } from '../../socket/types/ChatsSocketConnectionState.types';
import type { SocketMessageModel } from '../../socket/types/models/SocketMessageModel.types';
import {
	createThreadTimeline,
	type ThreadTimelineOptions,
} from '../createThreadTimeline';

const serviceConfig = createServiceConfig({
	baseUrl: 'https://example.test',
	accessToken: 'token',
});

const peer = {
	id: 'mem-1',
	contact: {
		sub: 's-1',
	},
	role: 'ROLE_MEMBER' as const,
};

const restMessage = (id: string, seq: number) =>
	({
		id,
		threadId: 't-1',
		body: `body ${id}`,
		type: 1,
		seq: String(seq),
		createdAt: String(seq * 1000),
	}) as MessageModel;

const socketMessage = (
	id: string,
	seq: number,
	extra: Partial<SocketMessageModel> = {},
): SocketMessageModel => ({
	id,
	sendId: undefined,
	threadId: 't-1',
	sender: peer,
	createdAt: seq * 1000,
	body: `body ${id}`,
	type: 'text',
	seq,
	...extra,
});

/** a socket client the test drives: emit events, fire a reconnect */
const fakeSocket = () => {
	const handlers = new Map<string, Set<IChatsSocketClientEventSubscriber>>();
	const reconnected = new Set<(p: ChatsSocketReconnectedPayload) => void>();
	return {
		onMessage: vi.fn(
			(name: ChatsSocketMessage, cb: IChatsSocketClientEventSubscriber) => {
				const set = handlers.get(name) ?? new Set();
				handlers.set(name, set);
				set.add(cb);
				return () => {
					set.delete(cb);
				};
			},
		),
		onReconnected: vi.fn((cb: (p: ChatsSocketReconnectedPayload) => void) => {
			reconnected.add(cb);
			return () => {
				reconnected.delete(cb);
			};
		}),
		emit: (name: ChatsSocketMessage, payload: unknown) => {
			for (const cb of handlers.get(name) ?? []) cb(payload);
		},
		reconnect: () => {
			for (const cb of reconnected)
				cb({
					attempt: 1,
				});
		},
		listenerCount: () =>
			[
				...handlers.values(),
			].reduce((n, set) => n + set.size, 0) + reconnected.size,
	};
};

const setup = (history: MessageModel[] = []) => {
	const socket = fakeSocket();
	const fetchMessageHistory = vi.fn(
		async (): Promise<MessageHistorySearchResult> =>
			({
				items: history,
				updatesCursor: 'cursor-1',
			}) as unknown as MessageHistorySearchResult,
	);
	const sendMessage = vi.fn(async () => ({
		id: 'm-server',
	}));
	const markRead = vi.fn(async () => {});
	const thread = {
		id: 't-1',
		serviceConfig,
		fetchMessageHistory,
		sendMessage,
		markRead,
	} as unknown as ThreadTimelineOptions['thread'];
	const timeline = createThreadTimeline({
		thread,
		socket,
		pageSize: 2,
	});
	return {
		socket,
		timeline,
		fetchMessageHistory,
		sendMessage,
		markRead,
	};
};

const ids = (timeline: ReturnType<typeof setup>['timeline']) =>
	timeline.getSnapshot().messages.map(({ id }) => id);

afterEach(() => {
	vi.restoreAllMocks();
});

describe('createThreadTimeline', () => {
	it('loads the newest page as ChatMessages and tells subscribers', async () => {
		const { timeline, fetchMessageHistory } = setup([
			restMessage('m-2', 2),
			restMessage('m-1', 1),
		]);
		const listener = vi.fn();
		timeline.subscribe(listener);

		await timeline.load();

		expect(fetchMessageHistory).toHaveBeenCalledWith({
			size: 2,
		});
		expect(ids(timeline)).toEqual([
			'm-1',
			'm-2',
		]);
		expect(timeline.getSnapshot().messages[0].createdAt).toBe(1000);
		expect(timeline.getSnapshot().loading).toBe(false);
		expect(listener).toHaveBeenCalled();
	});

	it('keeps the same snapshot while nothing changes', async () => {
		const { timeline } = setup([
			restMessage('m-1', 1),
		]);
		await timeline.load();
		const before = timeline.getSnapshot();

		expect(timeline.getSnapshot()).toBe(before);
	});

	it('pages older from the oldest message, and stops when there is no more', async () => {
		const { timeline, fetchMessageHistory } = setup([
			restMessage('m-3', 3),
			restMessage('m-4', 4),
		]);
		await timeline.load();
		fetchMessageHistory.mockResolvedValueOnce({
			items: [
				restMessage('m-2', 2),
			],
		} as unknown as MessageHistorySearchResult);

		await timeline.loadOlder();
		await timeline.loadOlder();

		expect(fetchMessageHistory).toHaveBeenNthCalledWith(2, {
			size: 2,
			cursorId: 'm-3',
			cursorBefore: false,
		});
		expect(fetchMessageHistory).toHaveBeenCalledTimes(2);
		expect(ids(timeline)).toEqual([
			'm-2',
			'm-3',
			'm-4',
		]);
		expect(timeline.getSnapshot().hasOlder).toBe(false);
	});

	it('records a failed load as the snapshot error', async () => {
		const { timeline, fetchMessageHistory } = setup();
		fetchMessageHistory.mockRejectedValueOnce(new Error('offline'));

		await timeline.load();

		expect(timeline.getSnapshot()).toMatchObject({
			loading: false,
			error: 'offline',
		});
	});

	it('applies its thread socket events', async () => {
		const { timeline, socket } = setup([
			restMessage('m-1', 1),
		]);
		await timeline.load();

		socket.emit(ChatsSocketMessage.ThreadMessage, socketMessage('m-2', 2));
		socket.emit(ChatsSocketMessage.MessageEdited, {
			id: 'm-1',
			threadId: 't-1',
			editedBy: peer,
			body: 'edited',
			type: 'text',
			version: 1,
			createdAt: 1000,
			editedAt: 5000,
		});
		socket.emit(
			ChatsSocketMessage.ThreadMessage,
			socketMessage('x-1', 1, {
				threadId: 't-2',
			}),
		);

		expect(ids(timeline)).toEqual([
			'm-1',
			'm-2',
		]);
		expect(timeline.getSnapshot().messages[0].body).toBe('edited');
	});

	it('shows a send at once and swaps in the server message', async () => {
		const { timeline, sendMessage, socket } = setup();
		let resolveSend: (value: { id: string }) => void = () => {};
		sendMessage.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					resolveSend = resolve;
				}),
		);

		const sending = timeline.send({
			body: 'hi',
		});
		const [pending] = timeline.getSnapshot().messages;
		expect(pending).toMatchObject({
			body: 'hi',
			status: 'sending',
		});
		expect(sendMessage).toHaveBeenCalledWith(
			{
				body: 'hi',
			},
			{
				sendId: pending.sendId,
			},
		);

		socket.emit(
			ChatsSocketMessage.ThreadMessage,
			socketMessage('m-server', 3, {
				sendId: pending.sendId,
				body: 'hi',
			}),
		);
		resolveSend({
			id: 'm-server',
		});
		await sending;

		expect(timeline.getSnapshot().messages).toHaveLength(1);
		expect(timeline.getSnapshot().messages[0]).toMatchObject({
			id: 'm-server',
			body: 'hi',
		});
		expect(timeline.getSnapshot().messages[0].status).toBeUndefined();
	});

	it('marks a rejected send failed, rejects, and can discard only it', async () => {
		const { timeline, sendMessage } = setup([
			restMessage('m-1', 1),
		]);
		await timeline.load();
		sendMessage.mockRejectedValueOnce(new Error('403'));

		await expect(
			timeline.send({
				body: 'hi',
			}),
		).rejects.toThrow('403');
		const failed = timeline.getSnapshot().messages[1];
		expect(failed.status).toBe('failed');

		timeline.discardUnsent(failed.id);
		timeline.discardUnsent('m-1');
		expect(ids(timeline)).toEqual([
			'm-1',
		]);
	});

	it('edits, deletes and reacts through the API and shows the result', async () => {
		const { timeline } = setup([
			restMessage('m-1', 1),
		]);
		await timeline.load();
		vi.spyOn(serviceConfig.axiosInstance, 'patch').mockResolvedValue({
			data: {
				id: 'm-1',
				edited_at: '9000',
				version: 2,
			},
		});
		const post = vi
			.spyOn(serviceConfig.axiosInstance, 'post')
			.mockResolvedValueOnce({
				data: {
					action: 'SET',
					emoji: '👍',
				},
			})
			.mockResolvedValueOnce({
				data: {
					deleted_ids: [
						'm-1',
					],
					deleted_at: '9500',
				},
			});

		await timeline.edit('m-1', 'fixed');
		await timeline.react('m-1', '👍');
		await timeline.delete('m-1');

		expect(post).toHaveBeenNthCalledWith(1, '/v1/messages/m-1/reaction', {
			emoji: '👍',
		});
		expect(timeline.getSnapshot().messages[0]).toMatchObject({
			body: 'fixed',
			version: 2,
			reactions: [
				{
					emoji: '👍',
					count: 1,
					reactedByMe: true,
				},
			],
			deleted: true,
			deletedAt: 9500,
		});
	});

	it('marks read up to the newest message once', async () => {
		const { timeline, markRead } = setup([
			restMessage('m-1', 1),
			restMessage('m-2', 2),
		]);
		await timeline.load();

		await timeline.markRead();
		await timeline.markRead();

		expect(markRead).toHaveBeenCalledOnce();
		expect(markRead).toHaveBeenCalledWith({
			id: 'm-2',
		});
	});

	it('catches up from the last cursor after a reconnect', async () => {
		const { timeline, socket, fetchMessageHistory } = setup([
			restMessage('m-1', 1),
		]);
		await timeline.load();
		socket.emit(
			ChatsSocketMessage.ThreadMessage,
			socketMessage('m-2', 2, {
				updatesCursor: 'cursor-2',
			}),
		);
		// a later Connected must not move the cursor past the gap
		socket.emit(ChatsSocketMessage.Connected, {
			updatesCursor: 'cursor-9',
		});
		const post = vi
			.spyOn(serviceConfig.axiosInstance, 'post')
			.mockResolvedValue({
				data: {
					cursor: 'cursor-3',
					threads: [
						{
							thread_id: 't-1',
							messages: [
								{
									id: 'm-3',
									type: 1,
									seq: '3',
									created_at: '3000',
								},
							],
						},
					],
				},
			});

		socket.reconnect();
		await vi.waitFor(() => {
			expect(ids(timeline)).toEqual([
				'm-1',
				'm-2',
				'm-3',
			]);
		});

		expect(post).toHaveBeenCalledWith('/v1/updates', {
			cursor: 'cursor-2',
		});
		expect(fetchMessageHistory).toHaveBeenCalledOnce();
	});

	it('reloads the newest page when the catch-up says resync', async () => {
		const { timeline, socket, fetchMessageHistory } = setup([
			restMessage('m-1', 1),
		]);
		await timeline.load();
		vi.spyOn(serviceConfig.axiosInstance, 'post').mockResolvedValue({
			data: {
				cursor: 'cursor-5',
				resync: true,
			},
		});

		socket.emit(ChatsSocketMessage.Resync, {
			cursor: 'cursor-0',
		});

		await vi.waitFor(() => {
			expect(fetchMessageHistory).toHaveBeenCalledTimes(2);
		});
	});

	it('drops a catch-up that lands after dispose', async () => {
		const { timeline, fetchMessageHistory } = setup([
			restMessage('m-1', 1),
		]);
		await timeline.load();
		const before = timeline.getSnapshot();
		let respond: (value: unknown) => void = () => {};
		vi.spyOn(serviceConfig.axiosInstance, 'post').mockReturnValueOnce(
			new Promise((resolve) => {
				respond = resolve;
			}),
		);

		const catchingUp = timeline.catchUp();
		timeline.dispose();
		respond({
			data: {
				cursor: 'cursor-2',
				resync: true,
			},
		});
		await catchingUp;

		expect(timeline.getSnapshot()).toBe(before);
		expect(fetchMessageHistory).toHaveBeenCalledOnce();
	});

	it('dispose unsubscribes from the socket and ignores later events', async () => {
		const { timeline, socket } = setup();
		const listener = vi.fn();
		timeline.subscribe(listener);
		expect(socket.listenerCount()).toBeGreaterThan(0);

		timeline.dispose();
		socket.emit(ChatsSocketMessage.ThreadMessage, socketMessage('m-1', 1));

		expect(socket.listenerCount()).toBe(0);
		expect(listener).not.toHaveBeenCalled();
		expect(timeline.getSnapshot().messages).toEqual([]);
	});
});
