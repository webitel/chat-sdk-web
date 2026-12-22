import { describe, expect, it } from 'vitest';

import type { MessageModel } from '../../messages/types/Message.types';
import type { SocketMessageModel } from '../../socket/types/models/SocketMessageModel.types';
import { camelizeSocketPayload } from '../../socket/utils/camelizeSocketPayload';
import { toChatMessage } from '../utils/toChatMessage';

const peer = {
	id: 'mem-1',
	contact: {
		sub: 's-1',
		iss: 'i-1',
		name: 'Ann',
	},
	role: 'ROLE_MEMBER' as const,
};

const socketMessage: SocketMessageModel = {
	id: 'm-1',
	sendId: undefined,
	threadId: 't-1',
	sender: peer,
	createdAt: 1700000000000,
	editedAt: 1700000001000,
	body: 'hello',
	type: 'text',
	seq: 7,
	metadata: {
		order_id: '42',
	},
};

const restMessage = {
	id: 'm-1',
	threadId: 't-1',
	sender: {
		...peer,
		contact: {
			...peer.contact,
			createdAt: '1',
		},
		permissions: {
			canSendMessages: true,
		},
	},
	createdAt: '1700000000000',
	editedAt: '1700000001000',
	revisionCount: 1,
	body: 'hello',
	type: 1,
	seq: '7',
	metadata: {
		order_id: '42',
	},
} as MessageModel;

describe('toChatMessage', () => {
	it('gives the same message from history and from the socket', () => {
		const expected = {
			id: 'm-1',
			threadId: 't-1',
			seq: 7,
			type: 'text',
			body: 'hello',
			sender: {
				id: 'mem-1',
				contact: {
					sub: 's-1',
					iss: 'i-1',
					name: 'Ann',
				},
				role: 'ROLE_MEMBER',
			},
			createdAt: 1700000000000,
			editedAt: 1700000001000,
			metadata: {
				order_id: '42',
			},
		};

		expect(toChatMessage(socketMessage)).toEqual(expected);
		expect(toChatMessage(restMessage)).toEqual(expected);
	});

	it.each([
		[
			1,
			'text',
		],
		[
			2,
			'document',
		],
		[
			3,
			'image',
		],
		[
			4,
			'system',
		],
		[
			5,
			'interactive',
		],
		[
			6,
			'location',
		],
		[
			7,
			'contact',
		],
		[
			0,
			'unknown',
		],
		[
			42,
			'unknown',
		],
	])('maps the REST type code %i to %s', (code, type) => {
		expect(
			toChatMessage({
				...restMessage,
				type: code,
			}).type,
		).toBe(type);
	});

	it.each([
		[
			'missing',
			undefined,
		],
		[
			'0',
			0,
		],
		[
			'unknown',
			42,
		],
	])('reads a REST message with a system part and a %s type as system', (_label, code) => {
		const message = toChatMessage({
			...restMessage,
			type: code,
			system: {
				type: 'member_added',
			},
		});
		expect(message.type).toBe('system');
		expect(message.system).toEqual({
			type: 'member_added',
		});
	});

	it('marks a history message of another thread as merged into the one shown', () => {
		const rest = (threadId: string, shown?: string) =>
			toChatMessage(
				{
					id: 'm-1',
					threadId,
					type: 1,
				} as MessageModel,
				shown === undefined
					? undefined
					: {
							threadId: shown,
						},
			);

		expect(rest('t-0', 't-1').fromMergedThread).toBe(true);
		expect(rest('t-1', 't-1')).not.toHaveProperty('fromMergedThread');
		expect(rest('t-0')).not.toHaveProperty('fromMergedThread');
	});

	it('keeps a known REST type next to a system part', () => {
		expect(
			toChatMessage({
				...restMessage,
				type: 1,
				system: {
					type: 'member_added',
				},
			}).type,
		).toBe('text');
	});

	it.each([
		[
			'missing',
			undefined,
		],
		[
			'unknown',
			'notice',
		],
	])('reads a socket message with a system part and a %s type as system', (_label, type) => {
		const message = toChatMessage({
			...socketMessage,
			type: type as SocketMessageModel['type'],
			system: {
				type: 'member_removed',
			},
		});
		expect(message.type).toBe('system');
		expect(message.id).toBe(socketMessage.id);
	});

	it('reads an unknown socket type as unknown, as REST does', () => {
		expect(
			toChatMessage({
				...socketMessage,
				type: 'poll' as SocketMessageModel['type'],
			}).type,
		).toBe('unknown');
	});

	it('does not read an empty system part as a system message', () => {
		expect(
			toChatMessage({
				...restMessage,
				type: 42,
				system: {},
			}).type,
		).toBe('unknown');
		expect(
			toChatMessage({
				...socketMessage,
				type: 'notice',
				// the wire may send it empty
				system: {},
			} as unknown as SocketMessageModel).type,
		).toBe('unknown');
	});

	it('reads an unknown quoted type of a reply as unknown', () => {
		expect(
			toChatMessage({
				...socketMessage,
				replyTo: {
					messageId: 'm-0',
					type: 'poll',
				},
			} as unknown as SocketMessageModel).replyTo?.type,
		).toBe('unknown');
	});

	it.each([
		[
			'never changed',
			{
				revisionCount: 0,
			},
			undefined,
		],
		[
			'deleted only',
			{
				revisionCount: 1,
				deleted: true,
			},
			undefined,
		],
		[
			'edited, then deleted',
			{
				revisionCount: 2,
				deleted: true,
			},
			1700000001000,
		],
	])('REST editedAt counts as an edit only when revisions show one: %s', (_, revisions, editedAt) => {
		expect(
			toChatMessage({
				...restMessage,
				...revisions,
			}).editedAt,
		).toBe(editedAt);
	});

	it('a socket editedAt that is 0 or not after creation is no edit', () => {
		for (const editedAt of [
			0,
			1700000000000,
		]) {
			expect(
				toChatMessage({
					...socketMessage,
					editedAt,
				}).editedAt,
			).toBeUndefined();
		}
	});

	it('keeps the pressed button of a REST interactive message', () => {
		const message = toChatMessage({
			...restMessage,
			type: 5,
			reactedMetadata: {
				buttonCode: 'yes',
				callbackData: 'order-42',
				inReplyTo: 'm-1',
				reactedAt: '1700000002000',
				reactedBy: peer,
			},
		});

		expect(message.interactiveAnswer).toEqual({
			buttonCode: 'yes',
			callbackData: 'order-42',
			reactedAt: 1700000002000,
			reactedBy: peer,
		});
	});

	it("keeps the quoted message's sender and kind from both wires", () => {
		const quoted = {
			messageId: 'm-0',
			senderId: 'mem-1',
			body: 'the question',
			isDeleted: false,
		};
		const expected = {
			...quoted,
			sender: peer,
			type: 'document',
			createdAt: 1699999999000,
			attachmentKind: 'document',
			attachmentName: 'a.pdf',
		};

		const socketReply: SocketMessageModel = {
			...socketMessage,
			replyTo: {
				...quoted,
				sender: peer,
				type: 'document',
				createdAt: 1699999999000,
				attachmentKind: 'document',
				attachmentName: 'a.pdf',
			},
		};

		expect(toChatMessage(socketReply).replyTo).toEqual(expected);
		expect(
			toChatMessage({
				...restMessage,
				replyTo: {
					...quoted,
					sender: restMessage.sender,
					type: 'document',
					createdAt: '1699999999000',
					attachmentKind: 'document',
					attachmentName: 'a.pdf',
				},
			}).replyTo,
		).toEqual(expected);
	});

	it('gives interactive buttons the same typed shape from both wires', () => {
		// the delivery service passes interactive through raw, snake_case
		const frame = camelizeSocketPayload({
			message_event: {
				id: 'm-1',
				thread_id: 't-1',
				type: 'interactive',
				created_at: 1700000000000,
				interactive: {
					single_use: true,
					markup: {
						rows: [
							{
								buttons: [
									{
										id: 'yes',
										label: 'Yes',
										callback: {
											data: 'order-42',
										},
									},
								],
							},
						],
					},
				},
			},
		}) as {
			messageEvent: SocketMessageModel;
		};
		const fromSocket = toChatMessage(frame.messageEvent).interactive;
		const fromRest = toChatMessage({
			...restMessage,
			type: 5,
			interactive: {
				singleUse: true,
				markup: {
					rows: [
						{
							buttons: [
								{
									id: 'yes',
									label: 'Yes',
									callback: {
										data: 'order-42',
									},
								},
							],
						},
					],
				},
			},
		}).interactive;

		expect(fromSocket).toEqual(fromRest);
		expect(fromSocket?.markup?.rows?.[0].buttons?.[0].callback?.data).toBe(
			'order-42',
		);
	});

	it('fills in the thread for a message that does not carry it', () => {
		const message = toChatMessage(
			{
				id: 'm-2',
				body: 'hi',
				type: 1,
			} as MessageModel,
			{
				threadId: 't-9',
			},
		);

		expect(message.threadId).toBe('t-9');
		expect(message.createdAt).toBe(0);
	});

	it('turns REST attachments, reactions and deletion into the shared shape', () => {
		const message = toChatMessage({
			...restMessage,
			type: 2,
			documents: [
				{
					fileId: 'f-1',
					name: 'a.pdf',
					mime: 'application/pdf',
					size: '2048',
					url: 'https://files/a.pdf',
				},
			],
			reactions: [
				{
					emoji: '👍',
					count: 2,
					reactedByMe: true,
					lastReactedAt: '1700000002000',
				},
			],
			deleted: true,
			deletedAt: '1700000003000',
		} as MessageModel);

		expect(message.documents).toEqual([
			{
				id: 'f-1',
				name: 'a.pdf',
				mime: 'application/pdf',
				size: 2048,
				url: 'https://files/a.pdf',
			},
		]);
		expect(message.reactions).toEqual([
			{
				emoji: '👍',
				count: 2,
				reactedByMe: true,
			},
		]);
		expect(message.deleted).toBe(true);
		expect(message.deletedAt).toBe(1700000003000);
	});

	it('keeps the size of a REST image, so its box can be reserved before it loads', () => {
		const message = toChatMessage({
			...restMessage,
			type: 3,
			images: [
				{
					id: 'img-1',
					fileId: 'f-2',
					mime: 'image/png',
					url: 'https://files/b.png',
					width: 640,
					height: 480,
				},
				{
					fileId: 'f-3',
					mime: 'image/png',
					url: 'https://files/c.png',
				},
			],
		} as MessageModel);

		expect(message.images).toEqual([
			{
				id: 'f-2',
				mime: 'image/png',
				url: 'https://files/b.png',
				width: 640,
				height: 480,
			},
			{
				id: 'f-3',
				mime: 'image/png',
				url: 'https://files/c.png',
			},
		]);
		expect(Object.keys(message.images?.[1] ?? {})).not.toContain('width');
	});

	it('leaves out what the message does not have', () => {
		const message = toChatMessage({
			id: 'm-3',
			threadId: 't-1',
			type: 1,
		} as MessageModel);

		expect(Object.keys(message).sort()).toEqual([
			'body',
			'createdAt',
			'id',
			'threadId',
			'type',
		]);
	});
});
