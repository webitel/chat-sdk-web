import { afterEach, describe, expect, it, vi } from 'vitest';
import { createServiceConfig } from '../../configs';
import { mockAxios } from '../../shared/__tests__/helpers/restTestUtils';
import { getMessagesService } from '../api/Messages.api';
import { sendDocumentMessage } from '../utils/sendDocumentMessage';

const mediaUrl = 'https://example.test/im/media';

const config = (withMedia = false) =>
	createServiceConfig({
		baseUrl: 'https://example.test/api',
		accessToken: 'token',
		...(withMedia && {
			mediaUrl,
		}),
	});

const file = (name: string, size: number, type = 'text/plain') =>
	new File(
		[
			'x'.repeat(size),
		],
		name,
		{
			type,
		},
	);

type UploadConfig = {
	onUploadProgress?: (event: { loaded: number }) => void;
};

afterEach(() => {
	vi.restoreAllMocks();
});

describe('uploadMediaFiles', () => {
	it('opens an upload per file, puts its bytes, and reports progress over all files', async () => {
		const serviceConfig = config(true);
		const post = vi
			.spyOn(serviceConfig.axiosInstance, 'post')
			.mockResolvedValueOnce({
				data: {
					uploadId: 'up-1',
				},
			})
			.mockResolvedValueOnce({
				data: {
					uploadId: 'up-2',
				},
			});
		const put = vi
			.spyOn(serviceConfig.axiosInstance, 'put')
			.mockImplementationOnce(async (_url, _body, options) => {
				(options as UploadConfig).onUploadProgress?.({
					loaded: 2,
				});
				return {
					data: {
						fileId: 'f-1',
						name: 'a.txt',
						mimeType: 'text/plain',
						size: '4',
					},
				};
			})
			.mockResolvedValueOnce({
				data: {
					fileId: 'f-2',
					name: 'b.png',
					size: 6,
				},
			});
		const onProgress = vi.fn();
		const controller = new AbortController();
		const a = file('a.txt', 4);
		const b = file('b.png', 6, 'image/png');

		const uploaded = await getMessagesService(serviceConfig).uploadMediaFiles(
			mediaUrl,
			[
				a,
				b,
			],
			{
				onProgress,
				signal: controller.signal,
			},
		);

		expect(post).toHaveBeenNthCalledWith(
			1,
			mediaUrl,
			{
				name: 'a.txt',
			},
			{
				signal: controller.signal,
			},
		);
		expect(put).toHaveBeenNthCalledWith(
			1,
			mediaUrl,
			a,
			expect.objectContaining({
				params: {
					uploadId: 'up-1',
				},
				signal: controller.signal,
			}),
		);
		expect(put).toHaveBeenNthCalledWith(
			2,
			mediaUrl,
			b,
			expect.objectContaining({
				params: {
					uploadId: 'up-2',
				},
			}),
		);
		expect(onProgress.mock.calls.map(([progress]) => progress)).toEqual([
			{
				loaded: 2,
				total: 10,
			},
			{
				loaded: 4,
				total: 10,
			},
			{
				loaded: 10,
				total: 10,
			},
		]);
		expect(uploaded).toEqual([
			{
				fileId: 'f-1',
				name: 'a.txt',
				mimeType: 'text/plain',
				size: 4,
			},
			{
				fileId: 'f-2',
				name: 'b.png',
				mimeType: 'image/png',
				size: 6,
			},
		]);
	});

	it('rejects when the endpoint gives no uploadId', async () => {
		const serviceConfig = config(true);
		mockAxios(serviceConfig, 'post', {});

		await expect(
			getMessagesService(serviceConfig).uploadMediaFiles(mediaUrl, [
				file('a.txt', 1),
			]),
		).rejects.toThrow('No uploadId for a.txt');
	});
});

describe('uploadFiles (storage)', () => {
	it('reports progress capped at the files size, and passes the signal', async () => {
		const serviceConfig = config();
		const post = vi
			.spyOn(serviceConfig.axiosInstance, 'post')
			.mockImplementation(async (_url, _body, options) => {
				(options as UploadConfig).onUploadProgress?.({
					loaded: 9,
				});
				return {
					data: [],
				};
			});
		const onProgress = vi.fn();
		const controller = new AbortController();

		await getMessagesService(serviceConfig).uploadFiles(
			't-1',
			[
				file('a.txt', 4),
			],
			{
				onProgress,
				signal: controller.signal,
			},
		);

		expect(post).toHaveBeenCalledWith(
			'/storage/file/t-1/upload',
			expect.any(FormData),
			expect.objectContaining({
				signal: controller.signal,
			}),
		);
		expect(onProgress).toHaveBeenCalledWith({
			loaded: 4,
			total: 4,
		});
	});
});

describe('sendDocumentMessage with mediaUrl', () => {
	it('uploads to the media endpoint and sends the files by their media ids', async () => {
		const serviceConfig = config(true);
		const post = vi
			.spyOn(serviceConfig.axiosInstance, 'post')
			.mockResolvedValueOnce({
				data: {
					uploadId: 'up-1',
				},
			})
			.mockResolvedValueOnce({
				data: {
					id: 'm-1',
				},
			});
		vi.spyOn(serviceConfig.axiosInstance, 'put').mockResolvedValue({
			data: {
				fileId: 'f-1',
				name: 'a.txt',
				mimeType: 'text/plain',
				size: 4,
			},
		});
		const controller = new AbortController();

		await sendDocumentMessage(serviceConfig, {
			to: {
				threadId: 't-1',
			},
			files: file('a.txt', 4),
			body: 'caption',
			signal: controller.signal,
		});

		expect(post).toHaveBeenLastCalledWith(
			'/v1/messages/document',
			{
				to: {
					thread_id: 't-1',
				},
				body: 'caption',
				documents: [
					{
						file_name: 'a.txt',
						id: 'f-1',
						mime_type: 'text/plain',
						size_bytes: '4',
					},
				],
			},
			{
				signal: controller.signal,
			},
		);
		expect(post).not.toHaveBeenCalledWith(
			expect.stringContaining('/storage/'),
			expect.anything(),
			expect.anything(),
		);
	});
});
