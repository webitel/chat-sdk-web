import { afterEach, describe, expect, it, vi } from 'vitest';
import { createServiceConfig } from '../../configs';
import {
	mockAxios,
	testServiceConfig,
} from '../../shared/__tests__/helpers/restTestUtils';
import { getMessagesService } from '../api/Messages.api';
import { resolveUploadKey } from '../utils/resolveUploadKey';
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
	onUploadProgress?: (event: { loaded: number; total?: number }) => void;
};

const aborted = () => {
	const controller = new AbortController();
	controller.abort();
	return controller.signal;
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

	it('falls back to the file for a size or name the endpoint leaves out', async () => {
		const serviceConfig = config(true);
		vi.spyOn(serviceConfig.axiosInstance, 'post').mockResolvedValue({
			data: {
				uploadId: 'up',
			},
		});
		vi.spyOn(serviceConfig.axiosInstance, 'put')
			.mockResolvedValueOnce({
				data: {
					fileId: 7,
					name: '',
					size: '',
				},
			})
			.mockResolvedValueOnce({
				data: {
					fileId: 'f-2',
					size: 'n/a',
				},
			})
			.mockResolvedValueOnce({
				data: {
					fileId: 'f-3',
					size: null,
				},
			});

		const uploaded = await getMessagesService(serviceConfig).uploadMediaFiles(
			mediaUrl,
			[
				file('a.txt', 1),
				file('b.txt', 2),
				file('c.txt', 3),
			],
		);

		expect(
			uploaded.map(({ fileId, name, size }) => [
				fileId,
				name,
				size,
			]),
		).toEqual([
			[
				'7',
				'a.txt',
				1,
			],
			[
				'f-2',
				'b.txt',
				2,
			],
			[
				'f-3',
				'c.txt',
				3,
			],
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
	it('reports progress scaled from the multipart body to the files size, and passes the signal', async () => {
		const serviceConfig = config();
		const post = vi
			.spyOn(serviceConfig.axiosInstance, 'post')
			.mockImplementation(async (_url, _body, options) => {
				const { onUploadProgress } = options as UploadConfig;
				onUploadProgress?.({
					loaded: 6,
					total: 12,
				});
				// no body size known: capped at the files size
				onUploadProgress?.({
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
			'/storage/file/t-1/upload?channel=chat',
			expect.any(FormData),
			expect.objectContaining({
				signal: controller.signal,
			}),
		);
		expect(onProgress.mock.calls.map(([progress]) => progress)).toEqual([
			{
				loaded: 2,
				total: 4,
			},
			{
				loaded: 4,
				total: 4,
			},
		]);
	});
});

describe('mediaUrl', () => {
	it("takes a path from the host root on baseUrl's host, not under its /api", () => {
		expect(
			createServiceConfig({
				baseUrl: 'https://example.test/api',
				accessToken: 'token',
				mediaUrl: '/im/media',
			}).mediaUrl,
		).toBe('https://example.test/im/media');
		expect(config(true).mediaUrl).toBe(mediaUrl);
	});

	it('throws for a relative mediaUrl it cannot resolve', () => {
		expect(() =>
			createServiceConfig({
				baseUrl: '/api',
				accessToken: 'token',
				mediaUrl: '/im/media',
			}),
		).toThrow('give a full URL');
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

		expect(post).toHaveBeenLastCalledWith('/v1/messages/document', {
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
		});
		expect(post).not.toHaveBeenCalledWith(
			expect.stringContaining('/storage/'),
			expect.anything(),
			expect.anything(),
		);
	});
});

describe('uploadMediaFiles abort', () => {
	it('closes the upload aborted while its bytes go', async () => {
		const serviceConfig = config(true);
		const controller = new AbortController();
		vi.spyOn(serviceConfig.axiosInstance, 'post').mockResolvedValue({
			data: {
				uploadId: 'up-1',
			},
		});
		vi.spyOn(serviceConfig.axiosInstance, 'put').mockImplementation(
			async () => {
				controller.abort();
				throw controller.signal.reason;
			},
		);
		const remove = vi
			.spyOn(serviceConfig.axiosInstance, 'delete')
			.mockRejectedValue(new Error('gone'));

		await expect(
			getMessagesService(serviceConfig).uploadMediaFiles(
				mediaUrl,
				[
					file('a.txt', 4),
				],
				{
					signal: controller.signal,
				},
			),
		).rejects.toMatchObject({
			name: 'AbortError',
		});
		expect(remove).toHaveBeenCalledWith(mediaUrl, {
			params: {
				uploadId: 'up-1',
			},
		});
	});

	it('leaves an upload that failed without an abort', async () => {
		const serviceConfig = config(true);
		vi.spyOn(serviceConfig.axiosInstance, 'post').mockResolvedValue({
			data: {
				uploadId: 'up-1',
			},
		});
		vi.spyOn(serviceConfig.axiosInstance, 'put').mockRejectedValue(
			new Error('too large'),
		);
		const remove = vi.spyOn(serviceConfig.axiosInstance, 'delete');

		await expect(
			getMessagesService(serviceConfig).uploadMediaFiles(
				mediaUrl,
				[
					file('a.txt', 4),
				],
				{
					signal: new AbortController().signal,
				},
			),
		).rejects.toThrow('too large');
		expect(remove).not.toHaveBeenCalled();
	});
});

describe('sendDocumentMessage abort', () => {
	it('does not send once the signal aborted during the upload', async () => {
		const serviceConfig = config(true);
		const controller = new AbortController();
		const post = vi
			.spyOn(serviceConfig.axiosInstance, 'post')
			.mockResolvedValue({
				data: {
					uploadId: 'up-1',
				},
			});
		vi.spyOn(serviceConfig.axiosInstance, 'put').mockImplementation(
			async () => {
				controller.abort();
				return {
					data: {
						fileId: 'f-1',
					},
				};
			},
		);

		await expect(
			sendDocumentMessage(serviceConfig, {
				to: {
					threadId: 't-1',
				},
				files: file('a.txt', 1),
				signal: controller.signal,
			}),
		).rejects.toMatchObject({
			name: 'AbortError',
		});
		expect(post).not.toHaveBeenCalledWith(
			'/v1/messages/document',
			expect.anything(),
		);
	});

	it('does not send files by reference with an aborted signal', async () => {
		const serviceConfig = config();
		const post = vi.spyOn(serviceConfig.axiosInstance, 'post');

		await expect(
			sendDocumentMessage(serviceConfig, {
				to: {
					threadId: 't-1',
				},
				uploaded: [
					{
						id: '42',
					},
				],
				signal: aborted(),
			}),
		).rejects.toMatchObject({
			name: 'AbortError',
		});
		expect(post).not.toHaveBeenCalled();
	});
});

describe('uploadFiles upload key', () => {
	it.each([
		[
			'+380501234567',
			'/storage/file/+380501234567:iss-1/upload?channel=chat',
		],
		[
			'v1/x?',
			'/storage/file/v1%2Fx%3F:iss-1/upload?channel=chat',
		],
	])('keeps a contact sub %s inside one path segment', async (sub, url) => {
		const serviceConfig = testServiceConfig();
		const post = mockAxios(serviceConfig, 'post', []);
		const key = resolveUploadKey({
			contact: {
				sub,
				iss: 'iss-1',
			},
		});

		await getMessagesService(serviceConfig).uploadFiles(
			key,
			new File([], 'a.pdf'),
		);

		expect(post.mock.calls[0][0]).toBe(url);
	});

	it('does not upload for a contact sub with a dot segment', async () => {
		const serviceConfig = testServiceConfig();
		const post = mockAxios(serviceConfig, 'post', []);
		const key = resolveUploadKey({
			contact: {
				sub: '../../v1/x',
				iss: 'iss-1',
			},
		});

		await expect(
			getMessagesService(serviceConfig).uploadFiles(
				key,
				new File([], 'a.pdf'),
			),
		).rejects.toThrow('Invalid URL path segment');
		expect(post).not.toHaveBeenCalled();
	});
});
