import { describe, expect, it } from 'vitest';

import { MessageAttachmentType } from '../../messages/enums/MessageAttachmentType.enum';
import { toPendingMessage } from '../utils/toPendingMessage';

const ids = {
	threadId: 't-1',
	sendId: 'local-1',
	createdAt: 1000,
};

describe('toPendingMessage', () => {
	it('shows a text send under its sendId', () => {
		expect(
			toPendingMessage(
				{
					body: 'hi',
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

	it('types a send by its attachments, with an empty body when none', () => {
		const files = [
			new File([], 'a.png'),
		];

		expect(
			toPendingMessage(
				{
					attachments: {
						type: MessageAttachmentType.Images,
						files,
					},
				},
				ids,
			),
		).toMatchObject({
			type: 'image',
			body: '',
		});
		expect(
			toPendingMessage(
				{
					attachments: {
						type: MessageAttachmentType.Documents,
						files,
					},
				},
				ids,
			).type,
		).toBe('document');
	});
});
