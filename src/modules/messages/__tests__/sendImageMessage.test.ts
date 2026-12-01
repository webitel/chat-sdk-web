import { describe, expect, it, vi } from 'vitest';

import { createServiceConfig } from '../../configs';
import { createMessagesService } from '../messagesService';

const serviceConfig = createServiceConfig({
	baseUrl: 'https://example.test',
	accessToken: 'token',
});

describe('sendImageMessage', () => {
	it('uploads images and sends them as a document message', async () => {
		const post = vi
			.spyOn(serviceConfig.axiosInstance, 'post')
			.mockResolvedValueOnce({
				data: [
					{
						id: 99,
						name: 'pic.png',
						size: 10,
						mime: 'image/png',
					},
				],
			})
			.mockResolvedValueOnce({
				data: {
					id: 'img-msg',
				},
			});
		const img = new File([], 'pic.png', {
			type: 'image/png',
		});

		const result = await createMessagesService(serviceConfig).sendImageMessage({
			files: img,
			body: 'look',
			to: {
				threadId: 'thread-img',
			},
		});

		expect(result).toEqual({
			id: 'img-msg',
		});
		expect(post).toHaveBeenLastCalledWith('/v1/messages/document', {
			body: 'look',
			to: {
				thread_id: 'thread-img',
			},
			documents: [
				{
					file_name: 'pic.png',
					id: '99',
					mime_type: 'image/png',
					size_bytes: '10',
				},
			],
		});
		post.mockRestore();
	});
});
