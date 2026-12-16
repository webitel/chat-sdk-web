import { describe, expect, it, vi } from 'vitest';
import { MessageAttachmentType } from '../enums/MessageAttachmentType.enum';
import type { IMessagesService } from '../messagesService';
import { routeMessageSend } from '../utils/routeMessageSend';

const service = () =>
	({
		sendTextMessage: vi.fn(async () => ({})),
		sendDocumentMessage: vi.fn(async () => ({})),
		sendImageMessage: vi.fn(async () => ({})),
	}) as unknown as IMessagesService & {
		sendTextMessage: ReturnType<typeof vi.fn>;
		sendDocumentMessage: ReturnType<typeof vi.fn>;
	};

describe('routeMessageSend upload options', () => {
	it('passes onProgress, onUploaded and signal to a send with files', async () => {
		const messagesService = service();
		const onProgress = vi.fn();
		const onUploaded = vi.fn();
		const { signal } = new AbortController();
		const files = [
			new File(
				[
					'x',
				],
				'a.txt',
			),
		];

		await routeMessageSend(
			messagesService,
			{
				threadId: 't-1',
			},
			{
				attachments: {
					type: MessageAttachmentType.Documents,
					files,
				},
			},
			{
				sendId: 's-1',
				onProgress,
				onUploaded,
				signal,
			},
		);

		expect(messagesService.sendDocumentMessage).toHaveBeenCalledWith({
			sendId: 's-1',
			to: {
				threadId: 't-1',
			},
			files,
			onProgress,
			onUploaded,
			signal,
			body: undefined,
		});
	});

	it('leaves them out of a text send', async () => {
		const messagesService = service();

		await routeMessageSend(
			messagesService,
			{
				threadId: 't-1',
			},
			{
				body: 'hi',
			},
			{
				sendId: 's-1',
				onProgress: vi.fn(),
				onUploaded: vi.fn(),
			},
		);

		expect(messagesService.sendTextMessage).toHaveBeenCalledWith({
			sendId: 's-1',
			to: {
				threadId: 't-1',
			},
			body: 'hi',
		});
	});
});
