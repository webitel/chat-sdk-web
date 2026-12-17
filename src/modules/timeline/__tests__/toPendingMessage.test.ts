import { describe, expect, it, vi } from 'vitest';

import { MessageAttachmentType } from '../../messages/enums/MessageAttachmentType.enum';
import type { ChatMessage } from '../types/ChatMessage.types';
import { toPendingMessage, toRetrySend } from '../utils/toPendingMessage';
import { peer } from './helpers/fixtures';

const ids = {
	threadId: 't-1',
	sendId: 'local-1',
	createdAt: 1000,
};

const shown = (extra: Partial<ChatMessage>) =>
	({
		id: 'm-1',
		threadId: 't-1',
		seq: 1,
		type: 'text',
		body: 'hello',
		createdAt: 500,
		sender: peer('ann'),
		...extra,
	}) as ChatMessage;

describe('toPendingMessage', () => {
	it('shows a text send under its sendId', () => {
		expect(
			toPendingMessage(
				{
					kind: 'message',
					params: {
						body: 'hi',
					},
				},
				ids,
			),
		).toEqual({
			id: 'local-1',
			sendId: 'local-1',
			threadId: 't-1',
			type: 'text',
			body: 'hi',
			createdAt: 1000,
		});
	});

	it('shows files by name, whether uploaded now or sent by reference', () => {
		const files = [
			new File(
				[
					'abc',
				],
				'a.pdf',
				{
					type: 'application/pdf',
				},
			),
		];

		expect(
			toPendingMessage(
				{
					kind: 'message',
					params: {
						attachments: {
							type: MessageAttachmentType.Documents,
							files,
						},
					},
				},
				ids,
			),
		).toMatchObject({
			type: 'document',
			body: '',
			documents: [
				{
					name: 'a.pdf',
					mime: 'application/pdf',
					size: 3,
				},
			],
		});
		expect(
			toPendingMessage(
				{
					kind: 'message',
					params: {
						attachments: {
							type: MessageAttachmentType.Images,
							uploaded: [
								{
									id: '42',
									fileName: 'a.png',
									mimeType: 'image/png',
								},
							],
						},
					},
				},
				ids,
			),
		).toMatchObject({
			type: 'image',
			images: [
				{
					id: '42',
					name: 'a.png',
					mime: 'image/png',
				},
			],
		});
	});

	it('gives each file uploaded now an object url, and a file sent by reference none', () => {
		let created = 0;
		const createObjectURL = vi
			.spyOn(URL, 'createObjectURL')
			.mockImplementation(() => {
				created += 1;
				return `blob:test/${created}`;
			});
		const file = (name: string, type: string) =>
			new File(
				[
					'abc',
				],
				name,
				{
					type,
				},
			);
		const image = file('a.png', 'image/png');
		const document = file('b.pdf', 'application/pdf');

		const images = toPendingMessage(
			{
				kind: 'message',
				params: {
					attachments: {
						type: MessageAttachmentType.Images,
						files: [
							image,
						],
					},
				},
			},
			ids,
		);
		const documents = toPendingMessage(
			{
				kind: 'message',
				params: {
					attachments: {
						type: MessageAttachmentType.Documents,
						files: document,
					},
				},
			},
			ids,
		);
		const byReference = toPendingMessage(
			{
				kind: 'message',
				params: {
					attachments: {
						type: MessageAttachmentType.Documents,
						uploaded: [
							{
								id: '42',
								fileName: 'c.pdf',
								mimeType: 'application/pdf',
							},
						],
					},
				},
			},
			ids,
		);

		expect(images.images?.[0]?.url).toBe('blob:test/1');
		expect(documents.documents?.[0]?.url).toBe('blob:test/2');
		expect(byReference.documents?.[0]).not.toHaveProperty('url');
		expect(createObjectURL.mock.calls).toEqual([
			[
				image,
			],
			[
				document,
			],
		]);
	});

	it('shows a location and a contact card', () => {
		expect(
			toPendingMessage(
				{
					kind: 'location',
					params: {
						latitude: 50.45,
						longitude: 30.52,
						name: 'Office',
					},
				},
				ids,
			),
		).toMatchObject({
			type: 'location',
			location: {
				latitude: 50.45,
				longitude: 30.52,
				name: 'Office',
			},
		});
		expect(
			toPendingMessage(
				{
					kind: 'contact',
					params: {
						name: 'Ann',
						phoneNumber: '+380',
					},
				},
				ids,
			),
		).toMatchObject({
			type: 'contact',
			contact: {
				name: 'Ann',
				phone: '+380',
			},
		});
	});

	it('quotes the shown message a reply answers', () => {
		const pending = toPendingMessage(
			{
				kind: 'message',
				params: {
					body: 'yes',
					replyToMessageId: 'm-1',
				},
			},
			{
				...ids,
				quoted: shown({}),
			},
		);

		expect(pending.replyTo).toEqual({
			messageId: 'm-1',
			senderId: 'ann',
			sender: peer('ann'),
			type: 'text',
			body: 'hello',
			createdAt: 500,
			isDeleted: undefined,
		});
	});
});

describe('toRetrySend', () => {
	it('repeats a text reply with retryOf', () => {
		expect(
			toRetrySend(
				shown({
					replyTo: {
						messageId: 'm-0',
					},
				}),
			),
		).toEqual({
			kind: 'message',
			params: {
				body: 'hello',
				replyToMessageId: 'm-0',
				retryOf: 'm-1',
			},
		});
	});

	it('repeats files by their storage ids, without uploading them', () => {
		expect(
			toRetrySend(
				shown({
					type: 'document',
					body: '',
					documents: [
						{
							id: '42',
							name: 'a.pdf',
							mime: 'application/pdf',
							size: 3,
						},
					],
				}),
			),
		).toEqual({
			kind: 'message',
			params: {
				body: undefined,
				attachments: {
					type: MessageAttachmentType.Documents,
					uploaded: [
						{
							id: '42',
							fileName: 'a.pdf',
							mimeType: 'application/pdf',
							sizeBytes: '3',
						},
					],
				},
				retryOf: 'm-1',
			},
		});
	});

	it('repeats a location and a contact card; throws for an interactive message', () => {
		expect(
			toRetrySend(
				shown({
					type: 'location',
					location: {
						latitude: 1,
						longitude: 2,
					},
				}),
			),
		).toEqual({
			kind: 'location',
			params: {
				latitude: 1,
				longitude: 2,
				retryOf: 'm-1',
			},
		});
		expect(
			toRetrySend(
				shown({
					type: 'contact',
					contact: {
						name: 'Ann',
						phone: '+380',
					},
				}),
			),
		).toMatchObject({
			kind: 'contact',
			params: {
				name: 'Ann',
				phoneNumber: '+380',
				retryOf: 'm-1',
			},
		});
		expect(() =>
			toRetrySend(
				shown({
					type: 'interactive',
				}),
			),
		).toThrow('A message of type interactive cannot be retried');
	});
});
