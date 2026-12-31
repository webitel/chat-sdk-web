import { AxiosError, AxiosHeaders, CanceledError } from 'axios';
import { describe, expect, it, vi } from 'vitest';
import { MessageUploadError } from '../../messages/classes/MessageUploadError.class';

import { MessageAttachmentType } from '../../messages/enums/MessageAttachmentType.enum';
import type {
	MessageHistorySearchResult,
	MessageModel,
	MessageSendOptions,
	MessageSendParams,
} from '../../messages/types/Message.types';
import {
	mockAxios,
	testServiceConfig,
} from '../../shared/__tests__/helpers/restTestUtils';
import { createFakeSocketClient } from '../../socket/__tests__/helpers/fakeSocketClient';
import { ChatsSocketMessage } from '../../socket/enums/ChatsSocketMessage.enum';
import {
	createThreadTimeline,
	type ThreadTimelineOptions,
} from '../createThreadTimeline';
import type { ChatMessage } from '../types/ChatMessage.types';
import { canRetryMessage } from '../utils/canRetryMessage';
import { peer, socketMessage } from './helpers/fixtures';

const serviceConfig = testServiceConfig();

const restMessage = (id: string, seq: number) =>
	({
		id,
		threadId: 't-1',
		body: `body ${id}`,
		type: 1,
		seq: String(seq),
		createdAt: String(seq * 1000),
	}) as MessageModel;

const setup = (
	history: MessageModel[] = [],
	readStates: {
		memberId: string;
		readUpToSeq: string;
		deliveredUpToSeq: string;
	}[] = [],
) => {
	const socket = createFakeSocketClient();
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
	const sendLocation = vi.fn(async () => ({
		id: 'm-location',
	}));
	const sendContact = vi.fn(async () => ({
		id: 'm-contact',
	}));
	const thread = {
		id: 't-1',
		serviceConfig,
		fetchMessageHistory,
		sendMessage,
		sendLocation,
		sendContact,
		markRead,
		readStates,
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
		sendLocation,
		markRead,
	};
};

const ids = (timeline: ReturnType<typeof setup>['timeline']) =>
	timeline.getSnapshot().messages.map(({ id }) => id);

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

	it('keeps a live message that arrives while the first page loads', async () => {
		const { timeline, socket, fetchMessageHistory } = setup();
		let respond: (result: MessageHistorySearchResult) => void = () => {};
		fetchMessageHistory.mockReturnValueOnce(
			new Promise((resolve) => {
				respond = resolve;
			}),
		);

		const loading = timeline.load();
		socket.emit(ChatsSocketMessage.ThreadMessage, socketMessage('m-3', 3));
		// the page was read on the server before m-3 was sent
		respond({
			items: [
				restMessage('m-2', 2),
				restMessage('m-1', 1),
			],
		} as unknown as MessageHistorySearchResult);
		await loading;

		expect(ids(timeline)).toEqual([
			'm-1',
			'm-2',
			'm-3',
		]);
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
			editedBy: peer(),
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

	it('shows a reply with the message it quotes, and sends the reply', async () => {
		const { timeline, sendMessage } = setup([
			restMessage('m-1', 1),
		]);
		await timeline.load();

		await timeline.send({
			body: 'yes',
			replyToMessageId: 'm-1',
		});

		expect(sendMessage).toHaveBeenCalledWith(
			{
				body: 'yes',
				replyToMessageId: 'm-1',
			},
			expect.anything(),
		);
		expect(timeline.getSnapshot().messages[1].replyTo).toMatchObject({
			messageId: 'm-1',
			body: 'body m-1',
		});
	});

	it('sends a location at once, like a message', async () => {
		const { timeline, sendLocation } = setup();
		let resolveSend: (value: { id: string }) => void = () => {};
		sendLocation.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					resolveSend = resolve;
				}),
		);

		const sending = timeline.sendLocation({
			latitude: 50.45,
			longitude: 30.52,
		});
		expect(timeline.getSnapshot().messages[0]).toMatchObject({
			type: 'location',
			status: 'sending',
		});
		resolveSend({
			id: 'm-location',
		});
		await sending;

		expect(timeline.getSnapshot().messages[0]).toMatchObject({
			id: 'm-location',
			status: 'sent',
		});
	});

	// apps rely on it: a rejected send never loses what was typed
	it('has shown a send as failed by the time it rejects', async () => {
		const { timeline, sendMessage } = setup();
		sendMessage.mockRejectedValueOnce(new Error('offline'));
		const sending = timeline.send({
			body: 'hi',
		});
		expect(timeline.getSnapshot().messages).toMatchObject([
			{
				body: 'hi',
				status: 'sending',
			},
		]);

		await expect(sending).rejects.toThrow('offline');

		expect(timeline.getSnapshot().messages).toMatchObject([
			{
				body: 'hi',
				status: 'failed',
			},
		]);
	});

	it('retries a send the server never got, as it was', async () => {
		const { timeline, sendMessage } = setup();
		sendMessage.mockRejectedValueOnce(new Error('offline'));
		await expect(
			timeline.send({
				body: 'hi',
			}),
		).rejects.toThrow('offline');
		const [failed] = timeline.getSnapshot().messages;

		await timeline.retry(failed.id);

		expect(sendMessage).toHaveBeenCalledTimes(2);
		expect(sendMessage).toHaveBeenLastCalledWith(
			{
				body: 'hi',
			},
			expect.anything(),
		);
		expect(ids(timeline)).toEqual([
			'm-server',
		]);
	});

	it('keeps a failed send in its place as newer messages arrive, and its retry goes where the server puts it', async () => {
		const { timeline, sendMessage, socket } = setup([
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

		socket.emit(ChatsSocketMessage.ThreadMessage, socketMessage('m-2', 2));
		expect(ids(timeline)).toEqual([
			'm-1',
			failed.id,
			'm-2',
		]);

		await timeline.retry(failed.id);
		socket.emit(
			ChatsSocketMessage.ThreadMessage,
			socketMessage('m-server', 3, {
				body: 'hi',
			}),
		);
		expect(ids(timeline)).toEqual([
			'm-1',
			'm-2',
			'm-server',
		]);
	});

	it('gives a rejected send its failure, and a retry starts without it', async () => {
		const { timeline, sendMessage } = setup();
		const tooLarge = new AxiosError(
			'Request failed with status code 413',
			AxiosError.ERR_BAD_REQUEST,
			undefined,
			undefined,
			{
				status: 413,
				statusText: 'Payload Too Large',
				data: '',
				headers: {},
				config: {
					headers: new AxiosHeaders(),
				},
			},
		);
		sendMessage.mockRejectedValueOnce(tooLarge);
		await expect(
			timeline.send({
				body: 'hi',
			}),
		).rejects.toBe(tooLarge);
		const [failed] = timeline.getSnapshot().messages;
		expect(failed).toMatchObject({
			status: 'failed',
			failure: {
				code: 'file_too_large',
			},
		});

		// the retry fails too, for another reason: only the new one shows
		sendMessage.mockRejectedValueOnce(new Error('offline'));
		await expect(timeline.retry(failed.id)).rejects.toThrow('offline');
		const [retried] = timeline.getSnapshot().messages;
		expect(retried.id).not.toBe(failed.id);
		expect(retried.failure).toEqual({
			code: 'send_failed',
		});

		// while it is sent again, and once confirmed, it has none
		let resolveSend: (value: { id: string }) => void = () => {};
		sendMessage.mockImplementationOnce(
			() =>
				new Promise((resolve) => {
					resolveSend = resolve;
				}),
		);
		const sent = timeline.retry(retried.id);
		expect(timeline.getSnapshot().messages).toEqual([
			expect.not.objectContaining({
				failure: expect.anything(),
			}),
		]);
		expect(timeline.getSnapshot().messages[0].status).toBe('sending');
		resolveSend({
			id: 'm-server',
		});
		await sent;
		const [confirmed] = timeline.getSnapshot().messages;
		expect(confirmed.id).toBe('m-server');
		expect(confirmed.status).toBe('sent');
		expect('failure' in confirmed).toBe(false);
	});

	it('tells files that did not upload from a refused send', async () => {
		const { timeline, sendMessage } = setup();
		sendMessage.mockRejectedValueOnce(
			new MessageUploadError(new Error('storage down')),
		);
		await expect(
			timeline.send({
				body: 'hi',
			}),
		).rejects.toBeInstanceOf(MessageUploadError);

		expect(timeline.getSnapshot().messages[0].failure).toEqual({
			code: 'upload_failed',
		});
	});

	it('discards a rejected send with its failure', async () => {
		const { timeline, sendMessage } = setup();
		sendMessage.mockRejectedValueOnce(new Error('offline'));
		await expect(
			timeline.send({
				body: 'hi',
			}),
		).rejects.toThrow('offline');
		const [failed] = timeline.getSnapshot().messages;
		expect(failed.failure).toEqual({
			code: 'send_failed',
		});

		timeline.discardUnsent(failed.id);
		expect(timeline.getSnapshot().messages).toEqual([]);
	});

	it('removes an aborted send without a failure', async () => {
		const { timeline, sendMessage } = setup();
		const controller = new AbortController();
		sendMessage.mockImplementationOnce(async () => {
			controller.abort();
			throw new CanceledError();
		});
		await expect(
			timeline.send(
				{
					body: 'hi',
				},
				{
					signal: controller.signal,
				},
			),
		).rejects.toBeInstanceOf(CanceledError);
		expect(timeline.getSnapshot().messages).toEqual([]);
	});

	it('shows why the server could not deliver a message, until its retry replaces it', async () => {
		const { timeline, socket } = setup([
			restMessage('m-1', 1),
		]);
		await timeline.load();
		socket.emit(ChatsSocketMessage.MessageStatus, {
			threadId: 't-1',
			messageId: 'm-1',
			status: 'failed',
			member: peer(),
			error: {
				code: 'recipient_unavailable',
				message: 'bot was blocked by the user',
			},
		});
		expect(timeline.getSnapshot().messages[0].failure).toEqual({
			code: 'recipient_unavailable',
			message: 'bot was blocked by the user',
		});

		await timeline.retry('m-1');
		const retry = timeline
			.getSnapshot()
			.messages.find(({ id }) => id === 'm-server');
		expect(retry?.status).toBe('sent');
		expect(retry && 'failure' in retry).toBe(false);

		socket.emit(ChatsSocketMessage.MessageDeleted, {
			id: 'm-1',
			threadId: 't-1',
			replacedBy: 'm-server',
		});
		expect(ids(timeline)).toEqual([
			'm-server',
		]);
	});

	it('canRetryMessage says what retry accepts', async () => {
		const { timeline, socket } = setup([
			restMessage('m-1', 1),
			{
				...restMessage('m-2', 2),
				type: 5,
			},
		]);
		await timeline.load();
		const failMessage = (messageId: string) =>
			socket.emit(ChatsSocketMessage.MessageStatus, {
				threadId: 't-1',
				messageId,
				status: 'failed',
				member: peer(),
			});
		const shown = (messageId: string) =>
			timeline.getSnapshot().messages.find(({ id }) => id === messageId);

		// not failed yet
		expect(canRetryMessage(shown('m-1') as ChatMessage)).toBe(false);
		await expect(timeline.retry('m-1')).rejects.toThrow('has not failed');

		failMessage('m-1');
		failMessage('m-2');
		// an interactive message is not one the timeline sends
		expect(canRetryMessage(shown('m-2') as ChatMessage)).toBe(false);
		await expect(timeline.retry('m-2')).rejects.toThrow('cannot be retried');

		expect(canRetryMessage(shown('m-1') as ChatMessage)).toBe(true);
		await expect(timeline.retry('m-1')).resolves.toBeUndefined();
	});

	it('retries a message the server could not deliver with retryOf, and keeps it until replaced', async () => {
		const { timeline, sendMessage, socket } = setup([
			restMessage('m-1', 1),
		]);
		await timeline.load();
		socket.emit(ChatsSocketMessage.MessageStatus, {
			threadId: 't-1',
			messageId: 'm-1',
			status: 'failed',
			member: peer(),
		});
		expect(timeline.getSnapshot().messages[0].status).toBe('failed');

		timeline.discardUnsent('m-1');
		expect(ids(timeline)).toEqual([
			'm-1',
		]);

		await timeline.retry('m-1');
		expect(sendMessage).toHaveBeenCalledWith(
			{
				body: 'body m-1',
				retryOf: 'm-1',
			},
			expect.anything(),
		);
		socket.emit(ChatsSocketMessage.MessageDeleted, {
			id: 'm-1',
			threadId: 't-1',
			replacedBy: 'm-server',
		});
		expect(ids(timeline)).toEqual([
			'm-server',
		]);
		await expect(timeline.retry('m-server')).rejects.toThrow('has not failed');
	});

	it('keeps a message the server could not deliver when its retry was aborted', async () => {
		const { timeline, sendMessage, socket } = setup([
			restMessage('m-1', 1),
		]);
		await timeline.load();
		socket.emit(ChatsSocketMessage.MessageStatus, {
			threadId: 't-1',
			messageId: 'm-1',
			status: 'failed',
			member: peer(),
		});
		const controller = new AbortController();
		sendMessage.mockImplementationOnce(async () => {
			controller.abort();
			throw controller.signal.reason;
		});

		await expect(
			timeline.retry('m-1', {
				signal: controller.signal,
			}),
		).rejects.toMatchObject({
			name: 'AbortError',
		});
		expect(timeline.getSnapshot().messages).toMatchObject([
			{
				id: 'm-1',
				status: 'failed',
			},
		]);
	});

	it('keeps one copy of a message the server could not deliver when its retry fails too', async () => {
		const { timeline, sendMessage, socket } = setup([
			restMessage('m-1', 1),
		]);
		await timeline.load();
		socket.emit(ChatsSocketMessage.MessageStatus, {
			threadId: 't-1',
			messageId: 'm-1',
			status: 'failed',
			member: peer(),
		});
		sendMessage.mockRejectedValueOnce(new Error('offline'));

		await expect(timeline.retry('m-1')).rejects.toThrow('offline');

		// the attempt goes: the original stays failed, to be retried again
		expect(timeline.getSnapshot().messages).toMatchObject([
			{
				id: 'm-1',
				status: 'failed',
			},
		]);
		await timeline.retry('m-1');
		expect(sendMessage).toHaveBeenLastCalledWith(
			{
				body: 'body m-1',
				retryOf: 'm-1',
			},
			expect.anything(),
		);
	});

	it('retries a confirmed send that failed before its seq arrived with retryOf, not as unsent', async () => {
		const { timeline, sendMessage, socket } = setup();
		sendMessage.mockResolvedValueOnce({
			id: 'm-confirmed',
		});
		await timeline.send({
			body: 'hi',
		});
		socket.emit(ChatsSocketMessage.MessageStatus, {
			threadId: 't-1',
			messageId: 'm-confirmed',
			status: 'failed',
			member: peer(),
		});
		expect(timeline.getSnapshot().messages[0]).toMatchObject({
			id: 'm-confirmed',
			status: 'failed',
		});

		timeline.discardUnsent('m-confirmed');
		expect(ids(timeline)).toEqual([
			'm-confirmed',
		]);

		await timeline.retry('m-confirmed');
		expect(sendMessage).toHaveBeenLastCalledWith(
			{
				body: 'hi',
				retryOf: 'm-confirmed',
			},
			expect.anything(),
		);
	});

	it('retries a confirmed file send that failed before its socket copy with the stored file ids', async () => {
		const { timeline, sendMessage, socket } = setup();
		const file = new File(
			[
				'abc',
			],
			'a.pdf',
			{
				type: 'application/pdf',
			},
		);
		const storedFile = {
			id: 'f-1',
			fileName: 'a.pdf',
			mimeType: 'application/pdf',
			sizeBytes: '3',
		};
		// the thread uploads the files, reports their storage ids, then sends
		sendMessage.mockImplementationOnce((async (
			_params: MessageSendParams,
			options: MessageSendOptions,
		) => {
			options.onUploaded?.([
				storedFile,
			]);
			return {
				id: 'm-confirmed',
			};
		}) as never);
		const onUploaded = vi.fn();
		await timeline.send(
			{
				attachments: {
					type: MessageAttachmentType.Documents,
					files: [
						file,
					],
				},
			},
			{
				onUploaded,
			},
		);
		expect(onUploaded).toHaveBeenCalledExactlyOnceWith([
			storedFile,
		]);
		// the server could not deliver it, and its own copy never came
		socket.emit(ChatsSocketMessage.MessageStatus, {
			threadId: 't-1',
			messageId: 'm-confirmed',
			status: 'failed',
			member: peer(),
		});

		await timeline.retry('m-confirmed');

		expect(sendMessage).toHaveBeenLastCalledWith(
			{
				attachments: {
					type: MessageAttachmentType.Documents,
					uploaded: [
						storedFile,
					],
				},
				retryOf: 'm-confirmed',
			},
			expect.anything(),
		);
	});

	it('edits, deletes and reacts through the API and shows the result', async () => {
		const { timeline } = setup([
			restMessage('m-1', 1),
		]);
		await timeline.load();
		mockAxios(serviceConfig, 'patch', {
			id: 'm-1',
			edited_at: '9000',
			version: 2,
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

	it('acks fetched history as delivered up to its newest seq, once', async () => {
		const { timeline, socket } = setup([
			restMessage('m-2', 2),
			restMessage('m-1', 1),
		]);

		await timeline.load();
		await timeline.load();

		expect(socket.ack).toHaveBeenCalledOnce();
		expect(socket.ack).toHaveBeenCalledWith({
			threadId: 't-1',
			seq: 2,
		});
	});

	it('acks a page loaded before the socket was accepted once it connects', async () => {
		const { timeline, socket } = setup([
			restMessage('m-1', 1),
		]);
		socket.ack.mockReturnValueOnce(false);

		await timeline.load();
		socket.emit(ChatsSocketMessage.Connected, {});

		expect(socket.ack).toHaveBeenCalledTimes(2);
		expect(socket.ack).toHaveBeenLastCalledWith({
			threadId: 't-1',
			seq: 1,
		});
	});

	it('presses an interactive button through the API and shows it', async () => {
		const { timeline } = setup([
			restMessage('m-1', 1),
		]);
		await timeline.load();
		const post = mockAxios(serviceConfig, 'post', {
			button_code: 'yes',
			in_reply_to: 'm-1',
			reacted_at: '9000',
		});

		await timeline.answerInteractive('m-1', {
			buttonCode: 'yes',
		});

		expect(post).toHaveBeenCalledWith('/v1/messages/interactive/m-1/callback', {
			button_code: 'yes',
		});
		expect(timeline.getSnapshot().messages[0].interactiveAnswer).toEqual({
			buttonCode: 'yes',
			reactedAt: 9000,
		});
	});

	it('finds the caller among the members by contact id, or by sub and iss', () => {
		const members = [
			{
				id: 'mem-ann',
				contact: {
					id: 'c-ann',
					sub: 's-ann',
					iss: 'i',
				},
			},
			{
				id: 'mem-me',
				contact: {
					id: 'c-me',
					sub: 's-me',
					iss: 'i',
				},
			},
		];
		const timeline = (self: ThreadTimelineOptions['self']) =>
			createThreadTimeline({
				thread: {
					id: 't-1',
					serviceConfig,
					members,
				} as unknown as ThreadTimelineOptions['thread'],
				socket: createFakeSocketClient(),
				self,
			}).getSnapshot().selfMemberId;

		expect(
			timeline({
				id: 'c-me',
			}),
		).toBe('mem-me');
		expect(
			timeline({
				sub: 's-me',
				iss: 'i',
			}),
		).toBe('mem-me');
		expect(
			timeline({
				id: 'c-stranger',
			}),
		).toBeUndefined();
		expect(timeline(undefined)).toBeUndefined();
	});

	it("shows who read what from the thread's read states, kept through a load", async () => {
		const { timeline, socket } = setup(
			[
				restMessage('m-2', 2),
			],
			[
				{
					memberId: 'bob',
					readUpToSeq: '1',
					deliveredUpToSeq: '2',
				},
			],
		);
		expect(timeline.getSnapshot().readStates).toEqual({
			bob: {
				readUpToSeq: 1,
				deliveredUpToSeq: 2,
			},
		});

		await timeline.load();
		socket.emit(ChatsSocketMessage.MessageStatus, {
			threadId: 't-1',
			status: 'read',
			upToSeq: 2,
			member: peer('bob'),
		});

		expect(timeline.getSnapshot().readStates.bob).toEqual({
			readUpToSeq: 2,
			deliveredUpToSeq: 2,
		});
	});

	const mergedMessage = (id: string, seq: number) =>
		({
			...restMessage(id, seq),
			originThreadId: 't-0',
		}) as MessageModel;

	it("shows a merged thread's history by id, but acks and reads only this thread's", async () => {
		const { timeline, socket, markRead } = setup([
			restMessage('c-2', 2),
			mergedMessage('b-old-9', 9),
			restMessage('a-1', 1),
		]);

		await timeline.load();
		await timeline.markRead();

		expect(ids(timeline)).toEqual([
			'a-1',
			'b-old-9',
			'c-2',
		]);
		expect(timeline.getSnapshot().messages[1]?.originThreadId).toBe('t-0');
		expect(socket.ack).toHaveBeenCalledWith({
			threadId: 't-1',
			seq: 2,
		});
		expect(markRead).toHaveBeenCalledWith({
			id: 'c-2',
		});
	});

	it("reads up to this thread's highest seq when id order differs from it", async () => {
		// a burst: the message with seq 3 got the smaller id
		const { timeline, socket, markRead } = setup([
			restMessage('c-2', 2),
			restMessage('b-3', 3),
			mergedMessage('a-old-9', 9),
		]);

		await timeline.load();
		await timeline.markRead();

		expect(ids(timeline)).toEqual([
			'a-old-9',
			'b-3',
			'c-2',
		]);
		expect(socket.ack).toHaveBeenCalledWith({
			threadId: 't-1',
			seq: 3,
		});
		expect(markRead).toHaveBeenCalledWith({
			id: 'b-3',
		});
	});

	it("pages older from a merged thread's message", async () => {
		const { timeline, fetchMessageHistory } = setup([
			restMessage('c-1', 1),
			mergedMessage('b-old-9', 9),
		]);
		await timeline.load();
		fetchMessageHistory.mockResolvedValueOnce({
			items: [
				mergedMessage('a-old-8', 8),
			],
		} as unknown as MessageHistorySearchResult);

		await timeline.loadOlder();

		expect(fetchMessageHistory).toHaveBeenNthCalledWith(2, {
			size: 2,
			cursorId: 'b-old-9',
			cursorBefore: false,
		});
		expect(ids(timeline)).toEqual([
			'a-old-8',
			'b-old-9',
			'c-1',
		]);
	});

	it('warns and asks nothing to change or answer a message from a merged thread', async () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		const { timeline } = setup([
			mergedMessage('old-1', 1),
		]);
		await timeline.load();
		const patch = vi.spyOn(serviceConfig.axiosInstance, 'patch');
		const post = vi.spyOn(serviceConfig.axiosInstance, 'post');

		const before = timeline.getSnapshot();

		await timeline.edit('old-1', 'fixed');
		await timeline.react('old-1', '👍');
		await timeline.delete('old-1');
		await timeline.answerInteractive('old-1', {
			buttonCode: 'yes',
		});

		expect(warn).toHaveBeenCalledTimes(4);
		expect(timeline.getSnapshot()).toBe(before);
		expect(patch).not.toHaveBeenCalled();
		expect(post).not.toHaveBeenCalled();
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

	it("passes the files' upload options to the thread's send", async () => {
		const { timeline, sendMessage } = setup();
		await timeline.load();
		const onProgress = vi.fn();
		const { signal } = new AbortController();

		await timeline.send(
			{
				body: 'file',
			},
			{
				onProgress,
				signal,
			},
		);

		expect(sendMessage).toHaveBeenCalledWith(
			{
				body: 'file',
			},
			{
				sendId: expect.any(String),
				onProgress,
				signal,
			},
		);
	});

	it.each([
		[
			"the signal's reason",
			(signal: AbortSignal) => signal.reason,
		],
		[
			"axios' cancel error",
			() => new CanceledError(),
		],
	])('removes a send its signal aborted, rejecting with %s', async (_, abortError) => {
		const { timeline, sendMessage } = setup();
		await timeline.load();
		const controller = new AbortController();
		sendMessage.mockImplementationOnce(async () => {
			controller.abort();
			throw abortError(controller.signal);
		});

		const error = await timeline
			.send(
				{
					body: 'file',
				},
				{
					signal: controller.signal,
				},
			)
			.catch((cause: unknown) => cause);

		expect(error).toEqual(abortError(controller.signal));
		expect(timeline.getSnapshot().messages).toEqual([]);
	});

	it('removes a failed send whose retry was aborted', async () => {
		const { timeline, sendMessage } = setup();
		await timeline.load();
		sendMessage.mockRejectedValueOnce(new Error('network'));
		await timeline
			.send({
				body: 'file',
			})
			.catch(() => {});
		const failed = timeline.getSnapshot().messages[0];
		const controller = new AbortController();
		sendMessage.mockImplementationOnce(async () => {
			controller.abort();
			throw controller.signal.reason;
		});

		await expect(
			timeline.retry(failed.id, {
				signal: controller.signal,
			}),
		).rejects.toMatchObject({
			name: 'AbortError',
		});
		expect(timeline.getSnapshot().messages).toEqual([]);
		await expect(timeline.retry(failed.id)).rejects.toThrow('has not failed');
	});

	it('keeps a send failed when it failed for another reason after an abort', async () => {
		const { timeline, sendMessage } = setup();
		await timeline.load();
		const controller = new AbortController();
		sendMessage.mockImplementationOnce(async () => {
			controller.abort();
			throw new Error('server error');
		});

		await expect(
			timeline.send(
				{
					body: 'file',
				},
				{
					signal: controller.signal,
				},
			),
		).rejects.toThrow('server error');
		expect(timeline.getSnapshot().messages[0]?.status).toBe('failed');
	});

	it('sends a failed send again on retry, with new upload options', async () => {
		const { timeline, sendMessage } = setup();
		await timeline.load();
		sendMessage.mockRejectedValueOnce(new Error('network'));

		await expect(
			timeline.send(
				{
					body: 'file',
				},
				{
					signal: new AbortController().signal,
				},
			),
		).rejects.toThrow('network');
		const failed = timeline.getSnapshot().messages[0];
		expect(failed.status).toBe('failed');

		const onProgress = vi.fn();
		sendMessage.mockResolvedValueOnce({
			id: 'm-sent',
		});
		await timeline.retry(failed.id, {
			onProgress,
		});
		expect(sendMessage).toHaveBeenLastCalledWith(
			{
				body: 'file',
			},
			{
				sendId: expect.any(String),
				onProgress,
			},
		);
		expect(ids(timeline)).toEqual([
			'm-sent',
		]);
	});

	describe('markRead with the caller known (self)', () => {
		const withSelf = ({
			history,
			readUpToSeq,
			markRead = vi.fn(async () => {}),
		}: {
			history: MessageModel[];
			readUpToSeq?: string;
			markRead?: ReturnType<typeof vi.fn>;
		}) => {
			const socket = createFakeSocketClient();
			const timeline = createThreadTimeline({
				thread: {
					id: 't-1',
					serviceConfig,
					fetchMessageHistory: vi.fn(async () => ({
						items: history,
					})),
					markRead,
					members: [
						{
							id: 'mem-me',
							contact: {
								id: 'c-me',
							},
						},
					],
					readStates: readUpToSeq
						? [
								{
									memberId: 'mem-me',
									readUpToSeq,
								},
							]
						: [],
				} as unknown as ThreadTimelineOptions['thread'],
				socket,
				self: {
					id: 'c-me',
				},
			});
			return {
				timeline,
				socket,
				markRead,
			};
		};

		it("sends nothing when the thread's read state already has the newest message", async () => {
			const { timeline, markRead } = withSelf({
				history: [
					restMessage('m-2', 2),
				],
				readUpToSeq: '2',
			});
			await timeline.load();

			await timeline.markRead();

			expect(markRead).not.toHaveBeenCalled();
		});

		it('reads a newer message once, then moves its own read position', async () => {
			const { timeline, socket, markRead } = withSelf({
				history: [
					restMessage('m-2', 2),
				],
				readUpToSeq: '2',
			});
			await timeline.load();
			socket.emit(ChatsSocketMessage.ThreadMessage, socketMessage('m-3', 3));

			await timeline.markRead();
			await timeline.markRead();

			expect(markRead).toHaveBeenCalledOnce();
			expect(markRead).toHaveBeenCalledWith({
				id: 'm-3',
			});
			expect(timeline.getSnapshot().readStates['mem-me']?.readUpToSeq).toBe(3);
		});

		it('sends nothing for a message the caller read elsewhere (another tab or device)', async () => {
			const { timeline, socket, markRead } = withSelf({
				history: [
					restMessage('m-2', 2),
				],
				readUpToSeq: '2',
			});
			await timeline.load();
			socket.emit(ChatsSocketMessage.ThreadMessage, socketMessage('m-3', 3));
			socket.emit(ChatsSocketMessage.MessageStatus, {
				threadId: 't-1',
				status: 'read',
				upToSeq: 3,
				member: peer('mem-me'),
			});

			await timeline.markRead();

			expect(markRead).not.toHaveBeenCalled();
		});
	});

	it('does not send a failed read again, only a newer message', async () => {
		const { timeline, socket, markRead } = setup([
			restMessage('m-1', 1),
		]);
		markRead.mockRejectedValueOnce(new Error('500'));
		await timeline.load();

		await expect(timeline.markRead()).rejects.toThrow('500');
		await timeline.markRead();
		expect(markRead).toHaveBeenCalledOnce();

		socket.emit(ChatsSocketMessage.ThreadMessage, socketMessage('m-2', 2));
		await timeline.markRead();

		expect(markRead).toHaveBeenCalledTimes(2);
		expect(markRead).toHaveBeenLastCalledWith({
			id: 'm-2',
		});
	});

	it('tells the thread previews it read the thread', async () => {
		const socket = createFakeSocketClient();
		const previews = {
			applyRead: vi.fn(),
		};
		const timeline = createThreadTimeline({
			thread: {
				id: 't-1',
				serviceConfig,
				fetchMessageHistory: vi.fn(async () => ({
					items: [
						restMessage('m-2', 2),
					],
				})),
				markRead: vi.fn(async () => {}),
			} as unknown as ThreadTimelineOptions['thread'],
			socket,
			previews,
		});
		await timeline.load();

		await timeline.markRead();

		expect(previews.applyRead).toHaveBeenCalledWith('t-1', 2);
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
		const post = mockAxios(serviceConfig, 'post', {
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
		// what was missed is delivered now; m-2 came live, acked by the socket
		expect(socket.ack).toHaveBeenLastCalledWith({
			threadId: 't-1',
			seq: 3,
		});
	});

	it('reloads the newest page when the catch-up says resync', async () => {
		const { timeline, socket, fetchMessageHistory } = setup([
			restMessage('m-1', 1),
		]);
		await timeline.load();
		mockAxios(serviceConfig, 'post', {
			cursor: 'cursor-5',
			resync: true,
		});

		socket.emit(ChatsSocketMessage.Resync, {
			cursor: 'cursor-0',
		});

		await vi.waitFor(() => {
			expect(fetchMessageHistory).toHaveBeenCalledTimes(2);
		});
	});

	it('a resync reload drops messages the server no longer has, newer ones too', async () => {
		const { timeline, socket, fetchMessageHistory } = setup([
			restMessage('m-1', 1),
		]);
		await timeline.load();
		socket.emit(ChatsSocketMessage.ThreadMessage, socketMessage('m-2', 2));
		// m-2 was removed on the server; the reload's page lacks it
		fetchMessageHistory.mockResolvedValueOnce({
			items: [
				restMessage('m-1', 1),
			],
		} as unknown as MessageHistorySearchResult);
		mockAxios(serviceConfig, 'post', {
			cursor: 'cursor-5',
			resync: true,
		});

		socket.emit(ChatsSocketMessage.Resync, {
			cursor: 'cursor-0',
		});

		await vi.waitFor(() => {
			expect(ids(timeline)).toEqual([
				'm-1',
			]);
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

	describe('object urls of the files a send uploads', () => {
		const spyObjectUrls = () => {
			let created = 0;
			vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
				created += 1;
				return `blob:test/${created}`;
			});
			return vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
		};

		const png = (name: string) =>
			new File(
				[
					'png',
				],
				name,
				{
					type: 'image/png',
				},
			);

		const sendImages = ({
			timeline,
			upload,
		}: {
			timeline: ReturnType<typeof setup>['timeline'];
			upload?: Parameters<ReturnType<typeof setup>['timeline']['send']>[1];
		}) =>
			timeline.send(
				{
					attachments: {
						type: MessageAttachmentType.Images,
						files: [
							png('a.png'),
							png('b.png'),
						],
					},
				},
				upload,
			);

		/** the server's copy of the images: documents with their storage urls (ADR 5) */
		const serverCopy = (sendId?: string) =>
			socketMessage('m-server', 3, {
				sendId,
				type: 'document',
				body: '',
				documents: [
					{
						id: 'f-a',
						name: 'a.png',
						mime: 'image/png',
						url: 'https://host/f-a',
					},
					{
						id: 'f-b',
						name: 'b.png',
						mime: 'image/png',
						url: 'https://host/f-b',
					},
				],
			} as Parameters<typeof socketMessage>[2]);

		const urlsShown = (timeline: ReturnType<typeof setup>['timeline']) =>
			timeline
				.getSnapshot()
				.messages.flatMap(({ images = [], documents = [] }) => [
					...images.map(({ url }) => url),
					...documents.map(({ url }) => url),
				]);

		it('shows a sending image by its object url, and revokes it once the server copy replaces it', async () => {
			const revokeObjectURL = spyObjectUrls();
			const { timeline, sendMessage, socket } = setup();
			let resolveSend: (value: { id: string }) => void = () => {};
			sendMessage.mockImplementationOnce(
				() =>
					new Promise((resolve) => {
						resolveSend = resolve;
					}),
			);

			const sending = sendImages({
				timeline,
			});
			const [pending] = timeline.getSnapshot().messages;
			expect(pending.status).toBe('sending');
			expect(urlsShown(timeline)).toEqual([
				'blob:test/1',
				'blob:test/2',
			]);
			expect(revokeObjectURL).not.toHaveBeenCalled();

			socket.emit(ChatsSocketMessage.ThreadMessage, serverCopy(pending.sendId));
			resolveSend({
				id: 'm-server',
			});
			await sending;

			expect(urlsShown(timeline)).toEqual([
				'https://host/f-a',
				'https://host/f-b',
			]);
			expect(revokeObjectURL.mock.calls).toEqual([
				[
					'blob:test/1',
				],
				[
					'blob:test/2',
				],
			]);
		});

		it('keeps the object urls of a send confirmed before its server copy, until the copy comes', async () => {
			const revokeObjectURL = spyObjectUrls();
			const { timeline, socket } = setup();

			await sendImages({
				timeline,
			});
			expect(timeline.getSnapshot().messages[0]).toMatchObject({
				id: 'm-server',
				status: 'sent',
			});
			expect(urlsShown(timeline)).toEqual([
				'blob:test/1',
				'blob:test/2',
			]);
			expect(revokeObjectURL).not.toHaveBeenCalled();

			socket.emit(ChatsSocketMessage.ThreadMessage, serverCopy());

			expect(urlsShown(timeline)).toEqual([
				'https://host/f-a',
				'https://host/f-b',
			]);
			expect(revokeObjectURL).toHaveBeenCalledTimes(2);
		});

		it('revokes the object urls of a sent message deleted before its server copy', async () => {
			const revokeObjectURL = spyObjectUrls();
			const { timeline, socket } = setup();
			await sendImages({
				timeline,
			});

			socket.emit(ChatsSocketMessage.MessageDeleted, {
				id: 'm-server',
				threadId: 't-1',
			});

			expect(timeline.getSnapshot().messages[0].deleted).toBe(true);
			expect(revokeObjectURL).toHaveBeenCalledTimes(2);
		});

		it('keeps the object urls of a failed send', async () => {
			const revokeObjectURL = spyObjectUrls();
			const { timeline, sendMessage } = setup();
			sendMessage.mockRejectedValueOnce(new Error('network'));

			await expect(
				sendImages({
					timeline,
				}),
			).rejects.toThrow('network');

			expect(timeline.getSnapshot().messages[0].status).toBe('failed');
			expect(urlsShown(timeline)).toEqual([
				'blob:test/1',
				'blob:test/2',
			]);
			expect(revokeObjectURL).not.toHaveBeenCalled();
		});

		it('revokes the object urls of a failed send it discards', async () => {
			const revokeObjectURL = spyObjectUrls();
			const { timeline, sendMessage } = setup();
			sendMessage.mockRejectedValueOnce(new Error('network'));
			await expect(
				sendImages({
					timeline,
				}),
			).rejects.toThrow('network');

			timeline.discardUnsent(timeline.getSnapshot().messages[0].id);

			expect(revokeObjectURL.mock.calls).toEqual([
				[
					'blob:test/1',
				],
				[
					'blob:test/2',
				],
			]);
		});

		it('revokes the object urls of an aborted send', async () => {
			const revokeObjectURL = spyObjectUrls();
			const { timeline, sendMessage } = setup();
			const controller = new AbortController();
			sendMessage.mockImplementationOnce(async () => {
				controller.abort();
				throw new CanceledError();
			});

			await expect(
				sendImages({
					timeline,
					upload: {
						signal: controller.signal,
					},
				}),
			).rejects.toBeInstanceOf(CanceledError);

			expect(timeline.getSnapshot().messages).toEqual([]);
			expect(revokeObjectURL).toHaveBeenCalledTimes(2);
		});

		it('retries a failed send with new object urls, revoking the old ones once', async () => {
			const revokeObjectURL = spyObjectUrls();
			const { timeline, sendMessage } = setup();
			sendMessage.mockRejectedValueOnce(new Error('network'));
			await expect(
				sendImages({
					timeline,
				}),
			).rejects.toThrow('network');
			sendMessage.mockRejectedValueOnce(new Error('network'));

			await expect(
				timeline.retry(timeline.getSnapshot().messages[0].id),
			).rejects.toThrow('network');

			expect(urlsShown(timeline)).toEqual([
				'blob:test/3',
				'blob:test/4',
			]);
			expect(revokeObjectURL.mock.calls).toEqual([
				[
					'blob:test/1',
				],
				[
					'blob:test/2',
				],
			]);
		});

		it('sends files without object urls when making one throws', async () => {
			vi.spyOn(URL, 'createObjectURL').mockImplementation(() => {
				throw new TypeError('The "obj" argument must be an instance of Blob');
			});
			const { timeline, sendMessage } = setup();
			let resolveSend: (value: { id: string }) => void = () => {};
			sendMessage.mockImplementationOnce(
				() =>
					new Promise((resolve) => {
						resolveSend = resolve;
					}),
			);

			const sending = sendImages({
				timeline,
			});

			expect(sendMessage).toHaveBeenCalledOnce();
			const [pending] = timeline.getSnapshot().messages;
			expect(pending.status).toBe('sending');
			expect(pending.images).toEqual([
				{
					name: 'a.png',
					mime: 'image/png',
				},
				{
					name: 'b.png',
					mime: 'image/png',
				},
			]);
			resolveSend({
				id: 'm-server',
			});
			await sending;
		});

		it('drops an object url whose revoke throws, and revokes it no more', async () => {
			spyObjectUrls().mockImplementation(() => {
				throw new Error('revoke failed');
			});
			const { timeline, sendMessage } = setup();
			sendMessage.mockRejectedValueOnce(new Error('network'));
			await expect(
				sendImages({
					timeline,
				}),
			).rejects.toThrow('network');

			timeline.discardUnsent(timeline.getSnapshot().messages[0].id);
			timeline.dispose();

			expect(timeline.getSnapshot().messages).toEqual([]);
			expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2);
		});

		it('revokes the object urls on dispose, once, even when the send fails after', async () => {
			const revokeObjectURL = spyObjectUrls();
			const { timeline, sendMessage } = setup();
			let rejectSend: (reason: Error) => void = () => {};
			sendMessage.mockImplementationOnce(
				() =>
					new Promise((_resolve, reject) => {
						rejectSend = reject;
					}),
			);
			const sending = sendImages({
				timeline,
			});

			timeline.dispose();
			expect(revokeObjectURL).toHaveBeenCalledTimes(2);
			timeline.dispose();
			rejectSend(new Error('network'));
			await expect(sending).rejects.toThrow('network');

			expect(revokeObjectURL.mock.calls).toEqual([
				[
					'blob:test/1',
				],
				[
					'blob:test/2',
				],
			]);
		});
	});
});
