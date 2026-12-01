import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createServiceConfig } from '../../configs';
import { getMessagesService } from '../api/Messages.api';
import type {
	MessageSendImageParams,
	MessageSendImageRawResponse,
} from '../types/Message.types';
import { sendImageMessage } from '../utils/sendImageMessage';

vi.mock('../api/Messages.api', () => ({
	getMessagesService: vi.fn(),
}));

const mockUploadFiles = vi.fn();
const mockSendDocumentMessageApi = vi.fn();

const serviceConfig = createServiceConfig({
	baseUrl: 'https://example.test',
	accessToken: 'token',
});

beforeEach(() => {
	vi.mocked(getMessagesService).mockReturnValue({
		getMessageHistory: vi.fn(),
		getLeftThreadMessageHistory: vi.fn(),
		sendTextMessage: vi.fn(),
		uploadFiles: mockUploadFiles,
		sendDocumentMessage: mockSendDocumentMessageApi,
	});
	mockUploadFiles.mockReset();
	mockSendDocumentMessageApi.mockReset();
});

describe('sendImageMessage', () => {
	it('sends images as a document message that keeps their image mime type', async () => {
		const img = new File([], 'pic.png', {
			type: 'image/png',
		});
		mockUploadFiles.mockResolvedValue([
			{
				id: 99,
				name: 'pic.png',
				size: 10,
				mime: 'image/png',
				shared: '/s/p',
			},
		]);
		const apiResponse = {
			id: 'img-msg',
		} as MessageSendImageRawResponse;
		mockSendDocumentMessageApi.mockResolvedValue(apiResponse);

		const params: MessageSendImageParams = {
			files: img,
			to: {
				threadId: 'thread-img',
			},
			body: 'look at this',
		};
		const result = await sendImageMessage(serviceConfig, params);

		expect(result).toBe(apiResponse);
		expect(mockUploadFiles).toHaveBeenCalledWith('thread-img', [
			img,
		]);
		expect(mockSendDocumentMessageApi).toHaveBeenCalledWith({
			to: {
				threadId: 'thread-img',
			},
			body: 'look at this',
			documents: [
				{
					fileName: 'pic.png',
					id: '99',
					mimeType: 'image/png',
					sizeBytes: '10',
				},
			],
		});
	});

	it('rejects when no files are provided', async () => {
		const params = {
			files: [],
			to: {
				threadId: 't',
			},
		} as MessageSendImageParams;

		await expect(sendImageMessage(serviceConfig, params)).rejects.toThrow(
			'At least one file is required',
		);
		expect(mockUploadFiles).not.toHaveBeenCalled();
	});
});
