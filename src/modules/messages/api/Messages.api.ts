import { applyTransform } from '@webitel/api-services/api/transformers';
import type { ServiceConfig } from '../../configs';
import { encodePathSegment } from '../../shared/utils/encodePathSegment';
import {
	camelToSnakeKeys,
	snakeToCamelKeys,
	userDataKeys,
} from '../../shared/utils/keysOnlyTransforms';
import type {
	MessageHistorySearchParams,
	MessageHistorySearchRawResponse,
	MessageMediaUploadedFile,
	MessageSendDocumentRawResponse,
	MessageSendDocumentRequest,
	MessageSendTextParams,
	MessageSendTextRawResponse,
	MessageStorageUploadedFile,
	MessageUploadOptions,
} from '../types/Message.types';

/**
 * Message history for a thread: `GET /v1/{threadId}/messages`
 * @see webitel-im-api-gateway-v1-messagehistory
 */
interface IMessagesApiService {
	getMessageHistory: (
		threadId: string,
		params?: MessageHistorySearchParams,
	) => Promise<MessageHistorySearchRawResponse>;
	getLeftThreadMessageHistory: (
		threadId: string,
		params?: MessageHistorySearchParams,
	) => Promise<MessageHistorySearchRawResponse>;
	sendTextMessage: (
		params: MessageSendTextParams,
	) => Promise<MessageSendTextRawResponse>;
	uploadFiles: (
		uploadKey: string,
		file: File | readonly File[],
		options?: MessageUploadOptions,
	) => Promise<MessageStorageUploadedFile[]>;
	uploadMediaFiles: (
		mediaUrl: string,
		files: readonly File[],
		options?: MessageUploadOptions,
	) => Promise<MessageMediaUploadedFile[]>;
	sendDocumentMessage: (
		params: MessageSendDocumentRequest,
	) => Promise<MessageSendDocumentRawResponse>;
}

/**
 * History query params: the cursor is a nested proto message, which the
 * gateway reads as dotted names (`cursor.id`, not `cursor_id`).
 */
const toHistoryQueryParams = ({
	cursorId,
	cursorBefore,
	cursorAround,
	...params
}: MessageHistorySearchParams) => ({
	...(applyTransform(params, [
		camelToSnakeKeys({
			// `fields` names response fields, written in camelCase like the rest of the SDK
			convertArrayValues: [
				'fields',
			],
		}),
	]) as Record<string, unknown>),
	'cursor.id': cursorId,
	'cursor.before': cursorBefore,
	'cursor.around': cursorAround,
});

export const getMessagesService = ({
	axiosInstance,
}: ServiceConfig): IMessagesApiService => {
	async function getMessageHistory(
		threadId: string,
		params: MessageHistorySearchParams = {},
	): Promise<MessageHistorySearchRawResponse> {
		const response = await axiosInstance.get(
			`/v1/${encodePathSegment(threadId)}/messages`,
			{
				params: toHistoryQueryParams(params),
			},
		);
		return applyTransform(response.data, [
			snakeToCamelKeys({
				skipKeys: userDataKeys,
			}),
		]);
	}

	/**
	 * Messages of the periods the user has left in a thread:
	 * `GET /v1/threads/{threadId}/left_threads/messages`
	 * Same params and response shape as `getMessageHistory`.
	 */
	async function getLeftThreadMessageHistory(
		threadId: string,
		params: MessageHistorySearchParams = {},
	): Promise<MessageHistorySearchRawResponse> {
		const response = await axiosInstance.get(
			`/v1/threads/${encodePathSegment(threadId)}/left_threads/messages`,
			{
				params: toHistoryQueryParams(params),
			},
		);
		return applyTransform(response.data, [
			snakeToCamelKeys({
				skipKeys: userDataKeys,
			}),
		]);
	}

	async function sendTextMessage(
		params: MessageSendTextParams,
	): Promise<MessageSendTextRawResponse> {
		const transformedParams = applyTransform(params, [
			camelToSnakeKeys({
				skipKeys: userDataKeys,
			}),
		]);

		const response = await axiosInstance.post(
			'/v1/messages/text',
			transformedParams,
		);
		return applyTransform(response.data, [
			snakeToCamelKeys({
				skipKeys: userDataKeys,
			}),
		]);
	}

	/**
	 * @internal
	 *
	 * upload file to Storage before sending document/image message.
	 */
	async function uploadFiles(
		uploadKey: string,
		file: File | readonly File[],
		{ onProgress, signal }: MessageUploadOptions = {},
	): Promise<MessageStorageUploadedFile[]> {
		const formData = new FormData();

		const filesList = Array.isArray(file)
			? file
			: [
					file,
				];
		filesList.forEach((item) => {
			formData.append('file', item);
		});

		const total = filesList.reduce((sum, { size }) => sum + size, 0);
		const response = await axiosInstance.post(
			// storage hands out links only to files uploaded for a chat (WMSG-486)
			`/storage/file/${encodePathSegment(uploadKey)}/upload?channel=chat`,
			formData,
			{
				signal,
				...(onProgress && {
					// the multipart body is larger than the files: scale it to their size
					onUploadProgress: ({
						loaded,
						total: bodySize,
					}: {
						loaded: number;
						total?: number;
					}) =>
						onProgress({
							loaded: bodySize
								? Math.round((loaded / bodySize) * total)
								: Math.min(loaded, total),
							total,
						}),
				}),
			},
		);
		return applyTransform(response.data, [
			snakeToCamelKeys(),
		]) as MessageStorageUploadedFile[];
	}

	/** ends an upload session at once instead of when it expires; best effort */
	function closeMediaUpload(mediaUrl: string, uploadId: string) {
		void axiosInstance
			.delete(mediaUrl, {
				params: {
					uploadId,
				},
			})
			.catch(() => undefined);
	}

	/**
	 * @internal
	 *
	 * Uploads to the IM gateway's media endpoint, one file after another:
	 * `POST {mediaUrl}` with `{ name }` opens an upload (`{ uploadId }`), then
	 * `PUT {mediaUrl}?uploadId=…` sends the file's bytes and answers the stored
	 * file (`{ fileId, name, mimeType, size }`). An upload aborted while its
	 * bytes go is closed with `DELETE {mediaUrl}?uploadId=…`.
	 */
	async function uploadMediaFiles(
		mediaUrl: string,
		files: readonly File[],
		{ onProgress, signal }: MessageUploadOptions = {},
	): Promise<MessageMediaUploadedFile[]> {
		const total = files.reduce((sum, { size }) => sum + size, 0);
		let done = 0;
		const uploaded: MessageMediaUploadedFile[] = [];
		for (const file of files) {
			const created = await axiosInstance.post<{
				uploadId?: string;
			}>(
				mediaUrl,
				{
					name: file.name,
				},
				{
					signal,
				},
			);
			const uploadId = created.data?.uploadId;
			if (!uploadId) throw new Error(`No uploadId for ${file.name}`);
			const response = await axiosInstance
				.put<
					Partial<Omit<MessageMediaUploadedFile, 'size'>> & {
						size?: number | string | null;
					}
				>(mediaUrl, file, {
					params: {
						uploadId,
					},
					signal,
					...(onProgress && {
						onUploadProgress: ({ loaded }: { loaded: number }) =>
							onProgress({
								loaded: done + Math.min(loaded, file.size),
								total,
							}),
					}),
				})
				.catch((err: unknown) => {
					// an upload that failed otherwise stays open: it can be resumed
					if (signal?.aborted) closeMediaUpload(mediaUrl, uploadId);
					throw err;
				});
			const { fileId, name, mimeType, size } = response.data ?? {};
			if (!fileId) throw new Error(`No fileId for ${file.name}`);
			const answeredSize = Number(size);
			uploaded.push({
				fileId: `${fileId}`,
				name: name || file.name,
				mimeType: mimeType || file.type,
				size:
					size != null && size !== '' && Number.isFinite(answeredSize)
						? answeredSize
						: file.size,
			});
			done += file.size;
			onProgress?.({
				loaded: done,
				total,
			});
		}
		return uploaded;
	}

	/**
	 * @internal
	 *
	 * sendDocument message after files are uploaded to Storage.
	 */
	async function sendDocumentMessage(
		params: MessageSendDocumentRequest,
	): Promise<MessageSendDocumentRawResponse> {
		const transformedParams = applyTransform(params, [
			camelToSnakeKeys({
				skipKeys: userDataKeys,
			}),
		]);

		const response = await axiosInstance.post(
			'/v1/messages/document',
			transformedParams,
		);
		return applyTransform(response.data, [
			snakeToCamelKeys({
				skipKeys: userDataKeys,
			}),
		]);
	}

	return {
		getMessageHistory,
		getLeftThreadMessageHistory,
		sendTextMessage,
		uploadFiles,
		uploadMediaFiles,
		sendDocumentMessage,
	};
};
