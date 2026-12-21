import { describe, expect, it, vi } from 'vitest';

import type { MessageModel } from '../../messages/types/Message.types';
import { testServiceConfig } from '../../shared/__tests__/helpers/restTestUtils';
import { createFakeSocketClient } from '../../socket/__tests__/helpers/fakeSocketClient';
import { ChatsSocketMessage } from '../../socket/enums/ChatsSocketMessage.enum';
import {
	createThreadTimeline,
	type ThreadTimelineOptions,
} from '../createThreadTimeline';
import { peer, socketMessage } from './helpers/fixtures';

const serviceConfig = testServiceConfig();

const CLIENT = 'mem-client';
const ME = 'mem-me';

/** a REST text message from `sender` (the client by default) */
const restMessage = ({
	id,
	seq,
	sender = CLIENT,
	system = false,
}: {
	id: string;
	seq: number;
	sender?: string;
	system?: boolean;
}) =>
	({
		id,
		threadId: 't-1',
		body: `body ${id}`,
		// 4: system
		type: system ? 4 : 1,
		seq: String(seq),
		createdAt: String(seq * 1000),
		sender: {
			id: sender,
			contact: {
				sub: `sub-${sender}`,
			},
		},
		...(system && {
			system: {
				type: 'member_added',
			},
		}),
	}) as unknown as MessageModel;

/** client messages `m-<from>` … `m-<to>` */
const clientMessages = ({ from, to }: { from: number; to: number }) =>
	Array.from(
		{
			length: to - from + 1,
		},
		(_unused, index) =>
			restMessage({
				id: `m-${from + index}`,
				seq: from + index,
			}),
	);

/**
 * The server's history: newest first, paged by the oldest message's id. Read
 * on every fetch, so a test can add to `history` for a reload.
 */
const fakeHistory = ({
	history,
	pageSize,
}: {
	history: MessageModel[];
	pageSize: number;
}) =>
	vi.fn(async ({ cursorId }: { cursorId?: string }) => {
		const newestFirst = [
			...history,
		].sort((left, right) => Number(right.seq) - Number(left.seq));
		const start = cursorId
			? newestFirst.findIndex(({ id }) => id === cursorId) + 1
			: 0;
		const end = start + pageSize;
		return {
			items: newestFirst.slice(start, end),
			...(end < newestFirst.length && {
				nextCursor: {
					id: 'older',
				},
			}),
		};
	});

const setup = ({
	history = [],
	readUpToSeq,
	pageSize = 50,
	withSelf = true,
	selfIsMember = true,
}: {
	history?: MessageModel[];
	readUpToSeq?: number;
	pageSize?: number;
	withSelf?: boolean;
	/** false: the caller joined after the timeline was made (no `selfMemberId`) */
	selfIsMember?: boolean;
}) => {
	const socket = createFakeSocketClient();
	const fetchMessageHistory = fakeHistory({
		history,
		pageSize,
	});
	const markRead = vi.fn(async () => {});
	const sendMessage = vi.fn(() => new Promise<never>(() => {}));
	const timeline = createThreadTimeline({
		thread: {
			id: 't-1',
			serviceConfig,
			fetchMessageHistory,
			markRead,
			sendMessage,
			members: [
				...(selfIsMember
					? [
							{
								id: ME,
								contact: {
									id: 'c-me',
									sub: `sub-${ME}`,
								},
							},
						]
					: []),
				{
					id: CLIENT,
					contact: {
						id: 'c-client',
						sub: `sub-${CLIENT}`,
					},
				},
			],
			readStates:
				readUpToSeq === undefined
					? []
					: [
							{
								memberId: ME,
								readUpToSeq: String(readUpToSeq),
							},
						],
		} as unknown as ThreadTimelineOptions['thread'],
		socket,
		pageSize,
		...(withSelf && {
			self: {
				id: 'c-me',
				sub: `sub-${ME}`,
			},
		}),
	});
	const arrive = ({
		id,
		seq,
		sender = CLIENT,
	}: {
		id: string;
		seq: number;
		sender?: string;
	}) =>
		socket.emit(
			ChatsSocketMessage.ThreadMessage,
			socketMessage(id, seq, {
				sender: peer(sender),
			}),
		);
	return {
		timeline,
		socket,
		fetchMessageHistory,
		markRead,
		sendMessage,
		arrive,
	};
};

const unread = ({
	timeline,
}: {
	timeline: ReturnType<typeof setup>['timeline'];
}) => {
	const { unreadFromId, unreadCount } = timeline.getSnapshot();
	return {
		unreadFromId,
		unreadCount,
	};
};

describe('createThreadTimeline: unread messages', () => {
	it('marks the first message after the own read position on load', async () => {
		const { timeline } = setup({
			history: clientMessages({
				from: 1,
				to: 4,
			}),
			readUpToSeq: 2,
		});

		await timeline.load();

		expect(
			unread({
				timeline,
			}),
		).toEqual({
			unreadFromId: 'm-3',
			unreadCount: 2,
		});
	});

	it('marks on load even when the view already says it is at the bottom', async () => {
		const { timeline } = setup({
			history: clientMessages({
				from: 1,
				to: 4,
			}),
			readUpToSeq: 2,
		});
		// an empty view is at its bottom before the page comes
		timeline.setAtBottom(true);

		await timeline.load();

		expect(timeline.getSnapshot().unreadFromId).toBe('m-3');
	});

	it('marks nothing on load when everything is read', async () => {
		const { timeline } = setup({
			history: clientMessages({
				from: 1,
				to: 2,
			}),
			readUpToSeq: 2,
		});

		await timeline.load();

		expect(
			unread({
				timeline,
			}),
		).toEqual({
			unreadFromId: undefined,
			unreadCount: 0,
		});
	});

	it('guesses nothing while the own read position is unknown', async () => {
		const { timeline, arrive } = setup({
			history: clientMessages({
				from: 1,
				to: 4,
			}),
		});

		await timeline.load();
		arrive({
			id: 'm-5',
			seq: 5,
		});

		expect(
			unread({
				timeline,
			}),
		).toEqual({
			unreadFromId: undefined,
			unreadCount: 0,
		});
	});

	it('guesses nothing without the caller, even with read positions', async () => {
		const { timeline, arrive } = setup({
			history: clientMessages({
				from: 1,
				to: 4,
			}),
			readUpToSeq: 2,
			withSelf: false,
		});

		await timeline.load();
		await timeline.markRead();
		arrive({
			id: 'm-5',
			seq: 5,
		});

		expect(
			unread({
				timeline,
			}),
		).toEqual({
			unreadFromId: undefined,
			unreadCount: 0,
		});
	});

	it('counts from what this timeline marked read when the server sent no position', async () => {
		const { timeline, arrive } = setup({
			history: clientMessages({
				from: 1,
				to: 2,
			}),
		});
		await timeline.load();
		await timeline.markRead();

		arrive({
			id: 'm-3',
			seq: 3,
		});

		expect(
			unread({
				timeline,
			}),
		).toEqual({
			unreadFromId: 'm-3',
			unreadCount: 1,
		});
	});

	it('marks a message that arrives away from the bottom', async () => {
		const { timeline, arrive } = setup({
			history: clientMessages({
				from: 1,
				to: 2,
			}),
			readUpToSeq: 2,
		});
		await timeline.load();

		arrive({
			id: 'm-3',
			seq: 3,
		});

		expect(
			unread({
				timeline,
			}),
		).toEqual({
			unreadFromId: 'm-3',
			unreadCount: 1,
		});
	});

	it('does not mark messages that arrive at the bottom, not even after scrolling away', async () => {
		const { timeline, arrive } = setup({
			history: clientMessages({
				from: 1,
				to: 2,
			}),
			readUpToSeq: 2,
		});
		await timeline.load();
		timeline.setAtBottom(true);

		arrive({
			id: 'm-3',
			seq: 3,
		});
		expect(
			unread({
				timeline,
			}),
		).toEqual({
			unreadFromId: undefined,
			unreadCount: 1,
		});

		timeline.setAtBottom(false);
		expect(timeline.getSnapshot().unreadFromId).toBeUndefined();

		arrive({
			id: 'm-4',
			seq: 4,
		});
		expect(
			unread({
				timeline,
			}),
		).toEqual({
			unreadFromId: 'm-4',
			unreadCount: 2,
		});
	});

	it('marks the first of a burst and counts them all', async () => {
		const { timeline, arrive } = setup({
			history: clientMessages({
				from: 1,
				to: 2,
			}),
			readUpToSeq: 2,
		});
		await timeline.load();

		for (const seq of [
			3,
			4,
			5,
		]) {
			arrive({
				id: `m-${seq}`,
				seq,
			});
		}

		expect(
			unread({
				timeline,
			}),
		).toEqual({
			unreadFromId: 'm-3',
			unreadCount: 3,
		});
	});

	it('leaves out own and system messages', async () => {
		const { timeline, arrive } = setup({
			history: [
				restMessage({
					id: 'm-1',
					seq: 1,
				}),
				restMessage({
					id: 'm-2',
					seq: 2,
					sender: ME,
				}),
				restMessage({
					id: 'm-3',
					seq: 3,
					system: true,
				}),
				restMessage({
					id: 'm-4',
					seq: 4,
				}),
			],
			readUpToSeq: 1,
		});

		await timeline.load();
		expect(
			unread({
				timeline,
			}),
		).toEqual({
			unreadFromId: 'm-4',
			unreadCount: 1,
		});

		arrive({
			id: 'm-5',
			seq: 5,
			sender: ME,
		});
		expect(timeline.getSnapshot().unreadCount).toBe(1);
	});

	it('never counts own messages still sending or never sent', async () => {
		const { timeline, sendMessage } = setup({
			history: clientMessages({
				from: 1,
				to: 2,
			}),
			readUpToSeq: 2,
		});
		await timeline.load();
		sendMessage.mockRejectedValueOnce(new Error('500'));

		await expect(
			timeline.send({
				body: 'never sent',
			}),
		).rejects.toThrow('500');
		void timeline.send({
			body: 'still sending',
		});

		expect(timeline.getSnapshot().messages.map(({ status }) => status)).toEqual(
			[
				undefined,
				undefined,
				'failed',
				'sending',
			],
		);
		expect(
			unread({
				timeline,
			}),
		).toEqual({
			unreadFromId: undefined,
			unreadCount: 0,
		});
	});

	it('drops the count as soon as it reads, and keeps the divider', async () => {
		const { timeline } = setup({
			history: clientMessages({
				from: 1,
				to: 4,
			}),
			readUpToSeq: 2,
		});
		await timeline.load();
		const listener = vi.fn();
		timeline.subscribe(listener);

		const reading = timeline.markRead();

		expect(listener).toHaveBeenCalled();
		expect(
			unread({
				timeline,
			}),
		).toEqual({
			unreadFromId: 'm-3',
			unreadCount: 0,
		});
		await reading;
		expect(timeline.getSnapshot().unreadFromId).toBe('m-3');
	});

	it('drops the count when the caller read elsewhere', async () => {
		const { timeline, socket } = setup({
			history: clientMessages({
				from: 1,
				to: 4,
			}),
			readUpToSeq: 2,
		});
		await timeline.load();

		socket.emit(ChatsSocketMessage.MessageStatus, {
			threadId: 't-1',
			status: 'read',
			upToSeq: 3,
			member: peer(ME),
		});

		expect(
			unread({
				timeline,
			}),
		).toEqual({
			unreadFromId: 'm-3',
			unreadCount: 1,
		});
	});

	it('brings a dismissed divider back only for later messages', async () => {
		const { timeline, arrive } = setup({
			history: clientMessages({
				from: 1,
				to: 4,
			}),
			readUpToSeq: 2,
		});
		await timeline.load();

		timeline.dismissUnread();
		expect(timeline.getSnapshot().unreadFromId).toBeUndefined();

		timeline.setAtBottom(true);
		timeline.setAtBottom(false);
		await timeline.load();
		expect(
			unread({
				timeline,
			}),
		).toEqual({
			unreadFromId: undefined,
			unreadCount: 2,
		});

		arrive({
			id: 'm-5',
			seq: 5,
		});
		expect(
			unread({
				timeline,
			}),
		).toEqual({
			unreadFromId: 'm-5',
			unreadCount: 3,
		});
	});

	it('pages back on load until the first unread message is shown, in one loading', async () => {
		const { timeline, fetchMessageHistory } = setup({
			history: clientMessages({
				from: 1,
				to: 7,
			}),
			readUpToSeq: 2,
			pageSize: 2,
		});
		const loadingSeen: boolean[] = [];
		timeline.subscribe(() => loadingSeen.push(timeline.getSnapshot().loading));

		await timeline.load();

		// [6, 7], [4, 5], [2, 3]
		expect(fetchMessageHistory).toHaveBeenCalledTimes(3);
		expect(
			unread({
				timeline,
			}),
		).toEqual({
			unreadFromId: 'm-3',
			unreadCount: 5,
		});
		expect(loadingSeen.at(-1)).toBe(false);
		expect(loadingSeen.slice(0, -1).every(Boolean)).toBe(true);
	});

	it('pages back at most three times, then marks the oldest message shown', async () => {
		const { timeline, fetchMessageHistory } = setup({
			history: clientMessages({
				from: 1,
				to: 20,
			}),
			readUpToSeq: 1,
			pageSize: 2,
		});

		await timeline.load();

		expect(fetchMessageHistory).toHaveBeenCalledTimes(4);
		expect(timeline.getSnapshot().messages[0].id).toBe('m-13');
		expect(
			unread({
				timeline,
			}),
		).toEqual({
			unreadFromId: 'm-13',
			unreadCount: 8,
		});
	});

	it('marks the oldest message shown when paging back fails', async () => {
		const { timeline, fetchMessageHistory } = setup({
			history: clientMessages({
				from: 1,
				to: 7,
			}),
			readUpToSeq: 2,
			pageSize: 2,
		});
		fetchMessageHistory.mockImplementationOnce(async () => ({
			items: clientMessages({
				from: 6,
				to: 7,
			}).reverse(),
		}));
		fetchMessageHistory.mockRejectedValueOnce(new Error('500'));

		await timeline.load();

		expect(timeline.getSnapshot()).toMatchObject({
			loading: false,
			error: '500',
			unreadFromId: 'm-6',
			unreadCount: 2,
		});
	});

	it('changes nothing after dispose', async () => {
		const { timeline } = setup({
			history: clientMessages({
				from: 1,
				to: 4,
			}),
			readUpToSeq: 2,
		});
		await timeline.load();
		const before = timeline.getSnapshot();
		timeline.dispose();

		timeline.dismissUnread();
		timeline.setAtBottom(true);

		expect(timeline.getSnapshot()).toBe(before);
	});

	describe('reloads (catch-up)', () => {
		/** at the bottom or not, two client messages come during a socket gap, then a resync reloads */
		const reloadAfterGap = async ({ atBottom }: { atBottom: boolean }) => {
			const history = clientMessages({
				from: 1,
				to: 2,
			});
			const { timeline, socket, fetchMessageHistory } = setup({
				history,
				readUpToSeq: 2,
			});
			await timeline.load();
			timeline.setAtBottom(atBottom);
			history.push(
				...clientMessages({
					from: 3,
					to: 4,
				}),
			);

			socket.emit(ChatsSocketMessage.Resync, {});
			await vi.waitFor(() => {
				expect(fetchMessageHistory).toHaveBeenCalledTimes(2);
				expect(timeline.getSnapshot().loading).toBe(false);
			});
			return timeline;
		};

		it('does not mark what a reload shows at the bottom, not even after scrolling away', async () => {
			const timeline = await reloadAfterGap({
				atBottom: true,
			});

			expect(
				unread({
					timeline,
				}),
			).toEqual({
				unreadFromId: undefined,
				unreadCount: 2,
			});
			timeline.setAtBottom(false);
			expect(timeline.getSnapshot().unreadFromId).toBeUndefined();
		});

		it('marks the first message a reload shows away from the bottom', async () => {
			const timeline = await reloadAfterGap({
				atBottom: false,
			});

			expect(
				unread({
					timeline,
				}),
			).toEqual({
				unreadFromId: 'm-3',
				unreadCount: 2,
			});
		});
	});

	describe('the caller joined after the timeline was made', () => {
		it('counts from what this timeline marked read, and tells own messages by contact', async () => {
			const { timeline, markRead, arrive } = setup({
				history: clientMessages({
					from: 1,
					to: 2,
				}),
				selfIsMember: false,
			});
			await timeline.load();
			expect(timeline.getSnapshot().selfMemberId).toBeUndefined();
			expect(timeline.getSnapshot().unreadCount).toBe(0);

			await timeline.markRead();
			expect(markRead).toHaveBeenCalledWith({
				id: 'm-2',
			});
			timeline.setAtBottom(true);
			timeline.setAtBottom(false);
			for (const seq of [
				3,
				4,
				5,
			]) {
				arrive({
					id: `m-${seq}`,
					seq,
				});
			}
			arrive({
				id: 'm-6',
				seq: 6,
				sender: ME,
			});

			expect(
				unread({
					timeline,
				}),
			).toEqual({
				unreadFromId: 'm-3',
				unreadCount: 3,
			});
		});

		it('guesses nothing before it marked anything', async () => {
			const { timeline } = setup({
				history: clientMessages({
					from: 1,
					to: 4,
				}),
				selfIsMember: false,
			});

			await timeline.load();

			expect(
				unread({
					timeline,
				}),
			).toEqual({
				unreadFromId: undefined,
				unreadCount: 0,
			});
		});
	});
});
