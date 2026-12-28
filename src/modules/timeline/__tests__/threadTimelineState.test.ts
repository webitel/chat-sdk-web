import { describe, expect, it } from 'vitest';

import { ChatsSocketMessage } from '../../socket/enums/ChatsSocketMessage.enum';
import type { UpdatesThreadChanges } from '../../updates/types/Updates.types';
import { TimelineAction } from '../enums/TimelineAction.enum';
import {
	applyActionResult,
	applyHistoryPage,
	applyReadStates,
	applySocketEvent,
	applyUpdates,
	createTimelineState,
} from '../state/threadTimelineState';
import type { ChatMessage } from '../types/ChatMessage.types';
import { peer, socketMessage } from './helpers/fixtures';

const chat = (id: string, seq: number, extra: Partial<ChatMessage> = {}) =>
	({
		id,
		threadId: 't-1',
		seq,
		type: 'text',
		body: `body ${id}`,
		createdAt: seq * 1000,
		...extra,
	}) as ChatMessage;

/** a message this client is sending: no seq, its id is its sendId */
const pending = (sendId: string, extra: Partial<ChatMessage> = {}) => ({
	...chat(sendId, 0, extra),
	seq: undefined,
	sendId,
});

const withHistory = (...messages: ChatMessage[]) =>
	applyHistoryPage(createTimelineState('t-1'), messages, {
		hasOlder: false,
	});

const ids = (state: { messages: readonly ChatMessage[] }) =>
	state.messages.map(({ id }) => id);

describe('history', () => {
	it('orders a page by id and records whether there is more', () => {
		const state = applyHistoryPage(
			createTimelineState('t-1'),
			[
				chat('m-3', 3),
				chat('m-1', 1),
				chat('m-2', 2),
			],
			{
				hasOlder: false,
			},
		);

		expect(ids(state)).toEqual([
			'm-1',
			'm-2',
			'm-3',
		]);
		expect(state.hasOlder).toBe(false);
	});

	it('merges an older page and keeps the identity of messages it repeats', () => {
		const first = withHistory(chat('m-3', 3), chat('m-4', 4));
		const next = applyHistoryPage(first, [
			chat('m-1', 1),
			chat('m-3', 3),
		]);

		expect(ids(next)).toEqual([
			'm-1',
			'm-3',
			'm-4',
		]);
		expect(next.messages[1]).toBe(first.messages[0]);
	});

	it('returns the same state for a page that changes nothing', () => {
		const state = withHistory(chat('m-1', 1));

		expect(
			applyHistoryPage(state, [
				chat('m-1', 1),
			]),
		).toBe(state);
	});

	it('keeps the shown object for the same content with its keys in another order', () => {
		const state = withHistory(chat('m-1', 1));
		const { id, ...rest } = chat('m-1', 1);
		const reordered = {
			...rest,
			id,
		} as ChatMessage;

		expect(Object.keys(reordered)).not.toEqual(Object.keys(state.messages[0]));
		expect(
			applyHistoryPage(state, [
				reordered,
			]),
		).toBe(state);
	});

	it('replace drops what the page does not have, but keeps unsent messages', () => {
		const sending = applyActionResult(withHistory(chat('m-1', 1)), {
			action: 'send',
			message: pending('local-1'),
		});
		const next = applyHistoryPage(
			sending,
			[
				chat('m-2', 2),
			],
			{
				replace: true,
			},
		);

		expect(ids(next)).toEqual([
			'm-2',
			'local-1',
		]);
	});

	it('replace keeps live messages that arrived while the page loaded', () => {
		const requested = withHistory(chat('m-1', 1));
		// the page was read up to m-2; m-3 came over the socket meanwhile
		const shown = applySocketEvent(requested, {
			name: ChatsSocketMessage.ThreadMessage,
			payload: socketMessage('m-3', 3),
		});
		const next = applyHistoryPage(
			shown,
			[
				chat('m-1', 1),
				chat('m-2', 2),
			],
			{
				replace: true,
				shownWhenRequested: requested.messages,
			},
		);

		expect(ids(next)).toEqual([
			'm-1',
			'm-2',
			'm-3',
		]);
	});

	it('replace with an empty page keeps live messages: the thread had none when fetched', () => {
		const requested = createTimelineState('t-1');
		const shown = applySocketEvent(requested, {
			name: ChatsSocketMessage.ThreadMessage,
			payload: socketMessage('m-1', 1),
		});

		expect(
			ids(
				applyHistoryPage(shown, [], {
					replace: true,
					shownWhenRequested: requested.messages,
				}),
			),
		).toEqual([
			'm-1',
		]);
	});

	it('replace drops messages shown before the request that the page lacks, newer ones too', () => {
		// m-3 was removed on the server while the socket was down
		const shown = withHistory(chat('m-1', 1), chat('m-2', 2), chat('m-3', 3));
		const next = applyHistoryPage(
			shown,
			[
				chat('m-1', 1),
				chat('m-2', 2),
			],
			{
				replace: true,
				shownWhenRequested: shown.messages,
			},
		);

		expect(ids(next)).toEqual([
			'm-1',
			'm-2',
		]);
	});

	it('replace with an empty page drops what was shown before the request', () => {
		const shown = withHistory(chat('m-1', 1));

		expect(
			ids(
				applyHistoryPage(shown, [], {
					replace: true,
					shownWhenRequested: shown.messages,
				}),
			),
		).toEqual([]);
	});

	it('replace keeps a send confirmed while the page loaded, still waiting for its socket copy', () => {
		const requested = applyActionResult(withHistory(chat('m-1', 1)), {
			action: 'send',
			message: pending('local-1'),
		});
		const sent = applyActionResult(requested, {
			action: 'sent',
			sendId: 'local-1',
			messageId: 'm-9',
		});
		const next = applyHistoryPage(
			sent,
			[
				chat('m-1', 1),
			],
			{
				replace: true,
				shownWhenRequested: requested.messages,
			},
		);

		expect(ids(next)).toEqual([
			'm-1',
			'm-9',
		]);
	});

	it('replace drops a send confirmed before the request that the page lacks', () => {
		const sent = applyActionResult(
			applyActionResult(withHistory(chat('m-1', 1)), {
				action: 'send',
				message: pending('local-1'),
			}),
			{
				action: 'sent',
				sendId: 'local-1',
				messageId: 'm-9',
			},
		);
		const next = applyHistoryPage(
			sent,
			[
				chat('m-1', 1),
			],
			{
				replace: true,
				shownWhenRequested: sent.messages,
			},
		);

		expect(ids(next)).toEqual([
			'm-1',
		]);
	});

	it('replace without shownWhenRequested keeps only unsent messages', () => {
		const shown = applySocketEvent(withHistory(chat('m-1', 1)), {
			name: ChatsSocketMessage.ThreadMessage,
			payload: socketMessage('m-3', 3),
		});

		expect(
			ids(
				applyHistoryPage(
					shown,
					[
						chat('m-1', 1),
					],
					{
						replace: true,
					},
				),
			),
		).toEqual([
			'm-1',
		]);
	});

	it('orders by id, as the server does, not by seq', () => {
		const state = withHistory(chat('b-1', 1), chat('a-2', 2));

		expect(ids(state)).toEqual([
			'a-2',
			'b-1',
		]);
	});

	it('keeps the messages of merged threads, and orders it all by id', () => {
		const merged = (id: string, seq: number) =>
			chat(id, seq, {
				originThreadId: 't-0',
			});

		const state = withHistory(
			chat('04-m2', 2),
			merged('03-old9', 9),
			chat('02-m1', 1),
			merged('01-old8', 8),
		);

		expect(ids(state)).toEqual([
			'01-old8',
			'02-m1',
			'03-old9',
			'04-m2',
		]);
	});

	it('keeps a failed message in its place among merged threads', () => {
		const old = chat('01-old8', 8, {
			originThreadId: 't-0',
		});
		const sending = applyActionResult(withHistory(old, chat('02-m1', 1)), {
			action: TimelineAction.Send,
			message: pending('s-1', {
				status: 'sending',
			}) as ChatMessage & {
				sendId: string;
			},
		});
		const failed = applyActionResult(sending, {
			action: TimelineAction.SendFailed,
			sendId: 's-1',
		});
		const state = applySocketEvent(failed, {
			name: ChatsSocketMessage.ThreadMessage,
			payload: socketMessage('03-m2', 2),
		});

		expect(ids(state)).toEqual([
			'01-old8',
			'02-m1',
			's-1',
			'03-m2',
		]);
		// this thread's seq, not the merged one's 8
		expect(state.messages[2].failedAfterSeq).toBe(1);
	});

	it("holds a failed message after this thread's highest seq, not the last merged one", () => {
		const sending = applyActionResult(
			withHistory(
				chat('01-m1', 1),
				chat('02-old8', 8, {
					originThreadId: 't-0',
				}),
			),
			{
				action: TimelineAction.Send,
				message: pending('s-1', {
					status: 'sending',
				}) as ChatMessage & {
					sendId: string;
				},
			},
		);
		const state = applyActionResult(sending, {
			action: TimelineAction.SendFailed,
			sendId: 's-1',
		});

		expect(state.messages.at(-1)).toMatchObject({
			id: 's-1',
			failedAfterSeq: 1,
		});
	});

	it('keeps a message merged when catch-up sends it without its earlier thread', () => {
		const state = applyUpdates(
			withHistory(
				chat('m-1', 1),
				chat('m-old', 9, {
					originThreadId: 't-0',
				}),
			),
			{
				threadId: 't-1',
				messages: [
					{
						id: 'm-old',
						threadId: 't-1',
						body: 'edited',
						type: 1,
						seq: '9',
						createdAt: '9000',
					},
				],
			} as unknown as UpdatesThreadChanges,
		);

		expect(state.messages.find(({ id }) => id === 'm-old')).toMatchObject({
			body: 'edited',
			originThreadId: 't-0',
		});
	});
});

describe('socket events', () => {
	it('adds a new message in id order', () => {
		const state = applySocketEvent(
			withHistory(chat('m-1', 1), chat('m-3', 3)),
			{
				name: ChatsSocketMessage.ThreadMessage,
				payload: socketMessage('m-2', 2),
			},
		);

		expect(ids(state)).toEqual([
			'm-1',
			'm-2',
			'm-3',
		]);
	});

	it('ignores another thread', () => {
		const state = withHistory(chat('m-1', 1));

		expect(
			applySocketEvent(state, {
				name: ChatsSocketMessage.ThreadMessage,
				payload: socketMessage('m-2', 2, {
					threadId: 't-2',
				}),
			}),
		).toBe(state);
	});

	it('applies an edit and ignores an older one that arrives later', () => {
		const edit = (version: number, body: string) => ({
			name: ChatsSocketMessage.MessageEdited,
			payload: {
				id: 'm-1',
				threadId: 't-1',
				editedBy: peer(),
				body,
				type: 'text' as const,
				version,
				createdAt: 1000,
				editedAt: 2000 + version,
			},
		});
		let state = applySocketEvent(withHistory(chat('m-1', 1)), edit(3, 'v3'));
		state = applySocketEvent(state, edit(2, 'v2'));

		expect(state.messages[0]).toMatchObject({
			body: 'v3',
			version: 3,
			editedAt: 2003,
		});
	});

	it('keeps a deleted message as a tombstone', () => {
		const state = applySocketEvent(withHistory(chat('m-1', 1)), {
			name: ChatsSocketMessage.MessageDeleted,
			payload: {
				id: 'm-1',
				threadId: 't-1',
				deletedBy: peer(),
				createdAt: 1000,
				deletedAt: 5000,
			},
		});

		expect(state.messages[0]).toMatchObject({
			deleted: true,
			deletedAt: 5000,
		});
	});

	it('removes a failed message replaced by its retry', () => {
		const state = applySocketEvent(
			withHistory(chat('m-1', 1), chat('m-2', 2)),
			{
				name: ChatsSocketMessage.MessageDeleted,
				payload: {
					id: 'm-1',
					threadId: 't-1',
					deletedBy: peer(),
					createdAt: 1000,
					deletedAt: 5000,
					replacedBy: 'm-2',
				},
			},
		);

		expect(ids(state)).toEqual([
			'm-2',
		]);
	});

	it('replaces the whole reaction bar', () => {
		const before = withHistory(
			chat('m-1', 1, {
				reactions: [
					{
						emoji: '👍',
						count: 3,
						reactedByMe: false,
					},
				],
			}),
		);
		const state = applySocketEvent(before, {
			name: ChatsSocketMessage.MessageReaction,
			payload: {
				messageId: 'm-1',
				threadId: 't-1',
				reactions: [
					{
						emoji: '❤️',
						count: 1,
						reactedByMe: true,
						lastReactedAt: '1',
					},
				],
			},
		});

		expect(state.messages[0].reactions).toEqual([
			{
				emoji: '❤️',
				count: 1,
				reactedByMe: true,
			},
		]);
	});

	it('moves a member read position forward only, and marks a failed message', () => {
		const status = (name: 'read' | 'delivered' | 'failed', extra: object) => ({
			name: ChatsSocketMessage.MessageStatus,
			payload: {
				threadId: 't-1',
				status: name,
				member: peer(),
				occurredAt: 1,
				...extra,
			},
		});
		let state = withHistory(chat('m-1', 1));
		state = applySocketEvent(
			state,
			status('read', {
				upToSeq: 5,
			}),
		);
		state = applySocketEvent(
			state,
			status('read', {
				upToSeq: 3,
			}),
		);
		state = applySocketEvent(
			state,
			status('delivered', {
				upToSeq: 7,
			}),
		);
		state = applySocketEvent(
			state,
			status('failed', {
				messageId: 'm-1',
			}),
		);

		expect(state.readStates['mem-1']).toEqual({
			readUpToSeq: 5,
			deliveredUpToSeq: 7,
		});
		expect(state.messages[0].status).toBe('failed');
	});
});

describe('own actions', () => {
	it('an edit response updates the message, and a late older event does not undo it', () => {
		let state = applyActionResult(withHistory(chat('m-1', 1)), {
			action: 'edit',
			messageId: 'm-1',
			body: 'fixed',
			response: {
				id: 'm-1',
				editedAt: '9000',
				version: 2,
			},
		});
		state = applySocketEvent(state, {
			name: ChatsSocketMessage.MessageEdited,
			payload: {
				id: 'm-1',
				threadId: 't-1',
				editedBy: peer(),
				body: 'older',
				type: 'text',
				version: 1,
				createdAt: 1000,
				editedAt: 8000,
			},
		});

		expect(state.messages[0]).toMatchObject({
			body: 'fixed',
			editedAt: 9000,
			version: 2,
		});
	});

	it('a delete response tombstones only a message it deleted', () => {
		const state = withHistory(chat('m-1', 1));

		expect(
			applyActionResult(state, {
				action: 'delete',
				messageId: 'm-1',
				response: {
					deletedIds: [],
					skipped: [
						{
							id: 'm-1',
						},
					],
				},
			}),
		).toBe(state);
		expect(
			applyActionResult(state, {
				action: 'delete',
				messageId: 'm-1',
				response: {
					deletedIds: [
						'm-1',
					],
					deletedAt: '5000',
				},
			}).messages[0],
		).toMatchObject({
			deleted: true,
			deletedAt: 5000,
		});
	});

	it('a reaction response moves the caller from their old emoji to the new one', () => {
		const state = withHistory(
			chat('m-1', 1, {
				reactions: [
					{
						emoji: '👍',
						count: 2,
						reactedByMe: true,
					},
					{
						emoji: '❤️',
						count: 1,
						reactedByMe: false,
					},
				],
			}),
		);
		const react = (action: string, emoji: string) =>
			applyActionResult(state, {
				action: 'react',
				messageId: 'm-1',
				response: {
					action,
					emoji,
				},
			}).messages[0].reactions;

		expect(react('SET', '❤️')).toEqual([
			{
				emoji: '👍',
				count: 1,
				reactedByMe: false,
			},
			{
				emoji: '❤️',
				count: 2,
				reactedByMe: true,
			},
		]);
		expect(react('REMOVED', '')).toEqual([
			{
				emoji: '👍',
				count: 1,
				reactedByMe: false,
			},
			{
				emoji: '❤️',
				count: 1,
				reactedByMe: false,
			},
		]);
		expect(
			applyActionResult(state, {
				action: 'react',
				messageId: 'm-1',
				response: {
					action: 'UNCHANGED',
				},
			}),
		).toBe(state);
	});

	it('a pressed button shows from the response, and keeps who pressed it from the event', () => {
		const state = withHistory(
			chat('m-1', 1, {
				type: 'interactive',
			}),
		);
		const callbackEvent = (buttonCode: string) =>
			({
				name: ChatsSocketMessage.InteractiveCallback,
				payload: {
					threadId: 't-1',
					messageId: 'm-1',
					buttonCode,
					callbackData: 'order-42',
					reactedAt: 2000,
					reactedBy: peer('me'),
					receiver: peer('bot'),
				},
			}) as const;
		const ownResponse = (current: typeof state) =>
			applyActionResult(current, {
				action: TimelineAction.AnswerInteractive,
				messageId: 'm-1',
				response: {
					buttonCode: 'yes',
					callbackData: 'order-42',
					reactedAt: '2000',
				},
			});

		expect(ownResponse(state).messages[0].interactiveAnswer).toEqual({
			buttonCode: 'yes',
			callbackData: 'order-42',
			reactedAt: 2000,
		});
		// the echo first, then the response: who pressed it stays
		const echoed = applySocketEvent(state, callbackEvent('yes'));
		expect(ownResponse(echoed).messages[0].interactiveAnswer).toMatchObject({
			buttonCode: 'yes',
			reactedBy: peer('me'),
		});
		// another button replaces the answer
		expect(
			applySocketEvent(echoed, callbackEvent('no')).messages[0]
				.interactiveAnswer?.buttonCode,
		).toBe('no');
	});

	it('an unsent message is shown last and replaced by its socket copy', () => {
		let state = applyActionResult(withHistory(chat('m-1', 1)), {
			action: 'send',
			message: pending('local-1', {
				createdAt: 99_999,
			}),
		});
		expect(state.messages[1]).toMatchObject({
			id: 'local-1',
			status: 'sending',
		});

		state = applySocketEvent(state, {
			name: ChatsSocketMessage.ThreadMessage,
			payload: socketMessage('m-2', 2, {
				sendId: 'local-1',
			}),
		});
		expect(ids(state)).toEqual([
			'm-1',
			'm-2',
		]);
		expect(state.messages[1].status).toBeUndefined();

		// the send's own response, after the echo: nothing left to do
		expect(
			applyActionResult(state, {
				action: 'sent',
				sendId: 'local-1',
				messageId: 'm-2',
			}),
		).toBe(state);
	});

	it("the server copy of a sent image replaces its images with the copy's documents, edited or not", () => {
		const documents = [
			{
				id: 'f-1',
				name: 'a.png',
				mime: 'image/png',
				url: 'https://host/f-1',
			},
		];
		const copy = {
			name: ChatsSocketMessage.ThreadMessage,
			payload: socketMessage('m-2', 2, {
				sendId: 'local-1',
				type: 'document',
				documents,
			} as Parameters<typeof socketMessage>[2]),
		} as const;
		const sending = (extra: Partial<ChatMessage> = {}) =>
			applyActionResult(createTimelineState('t-1'), {
				action: 'send',
				message: pending('local-1', {
					type: 'image',
					images: [
						{
							name: 'a.png',
							mime: 'image/png',
							url: 'blob:test/1',
						},
					],
					...extra,
				}),
			});

		for (const state of [
			sending(),
			// an edit newer than the copy keeps its body, not the send's files
			sending({
				body: 'edited',
				version: 5,
			}),
		]) {
			const [shown] = applySocketEvent(state, copy).messages;
			expect(shown).not.toHaveProperty('images');
			expect(shown.documents).toEqual(documents);
		}
	});

	it('a send confirmed before its echo takes the server id; a rejected one is failed', () => {
		const sending = applyActionResult(createTimelineState('t-1'), {
			action: 'send',
			message: pending('local-1'),
		});

		expect(
			applyActionResult(sending, {
				action: 'sent',
				sendId: 'local-1',
				messageId: 'm-9',
			}).messages[0],
		).toMatchObject({
			id: 'm-9',
			status: 'sent',
		});
		expect(
			applyActionResult(sending, {
				action: 'sendFailed',
				sendId: 'local-1',
			}).messages[0].status,
		).toBe('failed');
	});

	describe('a failed message without a seq stays where it failed', () => {
		const send = ({
			sendId,
			createdAt,
		}: {
			sendId: string;
			createdAt: number;
		}) => ({
			action: 'send' as const,
			message: pending(sendId, {
				createdAt,
			}),
		});
		const fail = (sendId: string) => ({
			action: 'sendFailed' as const,
			sendId,
		});
		const live = (
			id: string,
			seq: number,
			extra: Parameters<typeof socketMessage>[2] = {},
		) => ({
			name: ChatsSocketMessage.ThreadMessage,
			payload: socketMessage(id, seq, extra),
		});
		/** sends A then B after m-1 (server time 1000), on the client's clock */
		const sendTwo = () =>
			applyActionResult(
				applyActionResult(
					withHistory(chat('m-1', 1)),
					send({
						sendId: 'local-A',
						createdAt: 2000,
					}),
				),
				send({
					sendId: 'local-B',
					createdAt: 2100,
				}),
			);

		it('below an earlier send whose server copy came first, with a later server time', () => {
			let state = applySocketEvent(
				sendTwo(),
				live('m-A', 2, {
					sendId: 'local-A',
					createdAt: 2400,
				}),
			);
			state = applyActionResult(state, fail('local-B'));

			expect(ids(state)).toEqual([
				'm-1',
				'm-A',
				'local-B',
			]);
		});

		it('two failed sends keep the order they were made in, whichever failed first', () => {
			let state = applyActionResult(sendTwo(), fail('local-B'));
			state = applyActionResult(state, fail('local-A'));
			state = applySocketEvent(state, live('m-2', 2));

			expect(ids(state)).toEqual([
				'm-1',
				'local-A',
				'local-B',
				'm-2',
			]);
		});

		it('whatever the server clock, and a send made after it stays last', () => {
			for (const skew of [
				60_000,
				-60_000,
			]) {
				let state = applyActionResult(
					withHistory(
						chat('m-1', 1, {
							createdAt: 1000 + skew,
						}),
					),
					send({
						sendId: 'local-1',
						createdAt: 2000,
					}),
				);
				state = applyActionResult(state, fail('local-1'));
				state = applySocketEvent(
					state,
					live('m-2', 2, {
						createdAt: 3000 + skew,
					}),
				);
				state = applyActionResult(
					state,
					send({
						sendId: 'local-2',
						createdAt: 4000,
					}),
				);

				expect(ids(state)).toEqual([
					'm-1',
					'local-1',
					'm-2',
					'local-2',
				]);
			}
		});

		it('below a message that came while it was sending', () => {
			let state = applyActionResult(
				withHistory(chat('m-1', 1)),
				send({
					sendId: 'local-1',
					createdAt: 1500,
				}),
			);
			state = applySocketEvent(state, live('m-2', 2));
			state = applyActionResult(state, fail('local-1'));
			state = applySocketEvent(state, live('m-3', 3));

			expect(ids(state)).toEqual([
				'm-1',
				'm-2',
				'local-1',
				'm-3',
			]);
		});

		const statusFailed = {
			name: ChatsSocketMessage.MessageStatus,
			payload: {
				threadId: 't-1',
				status: 'failed',
				member: peer(),
				occurredAt: 1,
				messageId: 'm-9',
			},
		} as const;
		/** m-9 confirmed, then failed before its server copy; m-2 came after */
		const confirmedThenFailed = () => {
			const state = applyActionResult(
				applyActionResult(
					withHistory(chat('m-1', 1)),
					send({
						sendId: 'local-1',
						createdAt: 1500,
					}),
				),
				{
					action: 'sent',
					sendId: 'local-1',
					messageId: 'm-9',
				},
			);
			return applySocketEvent(
				applySocketEvent(state, statusFailed),
				live('m-2', 2),
			);
		};

		it('when confirmed but failed before its server copy, through every repeated failure', () => {
			const state = applySocketEvent(confirmedThenFailed(), statusFailed);

			expect(ids(state)).toEqual([
				'm-1',
				'm-9',
				'm-2',
			]);
			expect(state.messages[1].status).toBe('failed');
		});

		it('once deleted', () => {
			let state = applySocketEvent(confirmedThenFailed(), {
				name: ChatsSocketMessage.MessageDeleted,
				payload: {
					id: 'm-9',
					threadId: 't-1',
					deletedBy: peer(),
					createdAt: 1500,
					deletedAt: 5000,
				},
			});
			state = applySocketEvent(state, live('m-3', 3));

			expect(ids(state)).toEqual([
				'm-1',
				'm-9',
				'm-2',
				'm-3',
			]);
		});

		it('through a server copy without a seq', () => {
			let state = applySocketEvent(confirmedThenFailed(), {
				name: ChatsSocketMessage.ThreadMessage,
				payload: {
					...socketMessage('m-9', 0),
					seq: undefined,
				},
			});
			state = applySocketEvent(state, live('m-3', 3));

			expect(ids(state)).toEqual([
				'm-1',
				'm-9',
				'm-2',
				'm-3',
			]);
			expect(state.messages[1].status).toBe('failed');
		});
	});

	it("an upload gives the unsent message its files' storage ids, kept once confirmed", () => {
		const sending = applyActionResult(createTimelineState('t-1'), {
			action: 'send',
			message: pending('local-1', {
				type: 'document',
				body: '',
				documents: [
					{
						name: 'a.pdf',
						size: 3,
					},
					{
						name: 'b.pdf',
						size: 4,
					},
				],
			}),
		});
		const uploaded = applyActionResult(sending, {
			action: 'uploaded',
			sendId: 'local-1',
			files: [
				{
					id: 'f-1',
					fileName: 'a.pdf',
				},
				{
					id: 'f-2',
					fileName: 'b.pdf',
				},
			],
		});
		const confirmed = applyActionResult(uploaded, {
			action: 'sent',
			sendId: 'local-1',
			messageId: 'm-9',
		});

		expect(confirmed.messages[0]).toMatchObject({
			id: 'm-9',
			documents: [
				{
					id: 'f-1',
					name: 'a.pdf',
					size: 3,
				},
				{
					id: 'f-2',
					name: 'b.pdf',
					size: 4,
				},
			],
		});
		// nothing unsent under that sendId: nothing changes
		expect(
			applyActionResult(confirmed, {
				action: 'uploaded',
				sendId: 'local-1',
				files: [],
			}),
		).toBe(confirmed);
		// not one id per file: by position, a file could get another one's id
		expect(
			applyActionResult(sending, {
				action: 'uploaded',
				sendId: 'local-1',
				files: [
					{
						id: 'f-1',
						fileName: 'a.pdf',
					},
				],
			}),
		).toBe(sending);
	});

	it('an aborted send is removed, sending or failed; a confirmed one stays', () => {
		const sending = applyActionResult(withHistory(chat('m-1', 1)), {
			action: 'send',
			message: pending('local-1'),
		});
		const failed = applyActionResult(sending, {
			action: 'sendFailed',
			sendId: 'local-1',
		});
		const sent = applyActionResult(sending, {
			action: 'sent',
			sendId: 'local-1',
			messageId: 'm-2',
		});
		const abort = {
			action: 'sendAborted',
			sendId: 'local-1',
		} as const;

		expect(ids(applyActionResult(sending, abort))).toEqual([
			'm-1',
		]);
		expect(ids(applyActionResult(failed, abort))).toEqual([
			'm-1',
		]);
		expect(applyActionResult(sent, abort)).toBe(sent);
	});
});

describe('read states', () => {
	it('applies REST read states by member id, forward only', () => {
		const state = applyReadStates(createTimelineState('t-1'), [
			{
				memberId: 'ann',
				readUpToSeq: '5',
				deliveredUpToSeq: '7',
			},
			{
				member: {
					id: 'bob',
				},
				readUpToSeq: '3',
			},
		]);

		expect(state.readStates).toEqual({
			ann: {
				readUpToSeq: 5,
				deliveredUpToSeq: 7,
			},
			bob: {
				readUpToSeq: 3,
				deliveredUpToSeq: 3,
			},
		});
		expect(
			applyReadStates(state, [
				{
					memberId: 'ann',
					readUpToSeq: '4',
				},
			]),
		).toBe(state);
	});
});

describe('updates', () => {
	it('merges new and edited messages, deletions and read states of its thread', () => {
		const changes = {
			threadId: 't-1',
			messages: [
				{
					id: 'm-2',
					body: 'edited',
					type: 1,
					seq: '2',
					createdAt: '2000',
				},
				{
					id: 'm-4',
					body: 'new',
					type: 1,
					seq: '4',
					createdAt: '4000',
				},
			],
			deletedMessages: [
				{
					id: 'm-1',
					deletedAt: '6000',
				},
			],
			deletedMessageIds: [
				'm-3',
			],
			readStates: [
				{
					memberId: 'mem-2',
					readUpToSeq: '4',
				},
			],
		} as unknown as UpdatesThreadChanges;

		const state = applyUpdates(
			withHistory(chat('m-1', 1), chat('m-2', 2), chat('m-3', 3)),
			changes,
		);

		expect(ids(state)).toEqual([
			'm-1',
			'm-2',
			'm-3',
			'm-4',
		]);
		expect(state.messages[0]).toMatchObject({
			deleted: true,
			deletedAt: 6000,
		});
		expect(state.messages[1].body).toBe('edited');
		expect(state.messages[2].deleted).toBe(true);
		expect(state.messages[3].threadId).toBe('t-1');
		// what a member read reached them
		expect(state.readStates['mem-2']).toEqual({
			readUpToSeq: 4,
			deliveredUpToSeq: 4,
		});
	});

	it('ignores another thread', () => {
		const state = withHistory(chat('m-1', 1));

		expect(
			applyUpdates(state, {
				threadId: 't-2',
				messages: [],
			} as unknown as UpdatesThreadChanges),
		).toBe(state);
	});
});
