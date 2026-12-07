import { applyTransform } from '@webitel/api-services/api/transformers';
import type { ServiceConfig } from '../../configs';
import {
	camelToSnakeKeys,
	snakeToCamelKeys,
	userDataKeys,
} from '../../shared/utils/keysOnlyTransforms';
import type {
	MessageHistorySearchParams,
	MessageHistorySearchRawResponse,
	MessageSendDocumentRawResponse,
	MessageSendDocumentRequest,
	MessageSendTextParams,
	MessageSendTextRawResponse,
	MessageStorageUploadedFile,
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
	) => Promise<MessageStorageUploadedFile[]>;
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
		const response = await axiosInstance.get(`/v1/${threadId}/messages`, {
			params: toHistoryQueryParams(params),
		});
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
			`/v1/threads/${threadId}/left_threads/messages`,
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

		const response = await axiosInstance.post(
			`/storage/file/${uploadKey}/upload`,
			formData,
		);
		return applyTransform(response.data, [
			snakeToCamelKeys(),
		]) as MessageStorageUploadedFile[];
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
		sendDocumentMessage,
	};
};
