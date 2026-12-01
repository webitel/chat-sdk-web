import {
	applyTransform,
	camelToSnake,
	snakeToCamel,
} from '@webitel/api-services/api/transformers';
import type { ServiceConfig } from '../../configs';
import type {
	MessageDeleteRawResponse,
	MessageEditRawResponse,
	MessageHistorySearchParams,
	MessageHistorySearchRawResponse,
	MessageSendDocumentRawResponse,
	MessageSendDocumentRequest,
	MessageSendTextParams,
	MessageSendTextRawResponse,
	MessageSetReactionParams,
	MessageSetReactionRawResponse,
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
	editMessage: (
		messageId: string,
		body: string,
	) => Promise<MessageEditRawResponse>;
	deleteMessages: (
		messageIds: readonly string[],
	) => Promise<MessageDeleteRawResponse>;
	setReaction: (
		messageId: string,
		params: MessageSetReactionParams,
	) => Promise<MessageSetReactionRawResponse>;
}

export const getMessagesService = ({
	axiosInstance,
}: ServiceConfig): IMessagesApiService => {
	async function getMessageHistory(
		threadId: string,
		params: MessageHistorySearchParams = {},
	): Promise<MessageHistorySearchRawResponse> {
		const transformedParams = applyTransform(params, [
			camelToSnake(),
		]);

		const response = await axiosInstance.get(`/v1/${threadId}/messages`, {
			params: transformedParams,
		});
		return applyTransform(response.data, [
			snakeToCamel(),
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
		const transformedParams = applyTransform(params, [
			camelToSnake(),
		]);

		const response = await axiosInstance.get(
			`/v1/threads/${threadId}/left_threads/messages`,
			{
				params: transformedParams,
			},
		);
		return applyTransform(response.data, [
			snakeToCamel(),
		]);
	}

	async function sendTextMessage(
		params: MessageSendTextParams,
	): Promise<MessageSendTextRawResponse> {
		const transformedParams = applyTransform(params, [
			camelToSnake(),
		]);

		const response = await axiosInstance.post(
			'/v1/messages/text',
			transformedParams,
		);
		return applyTransform(response.data, [
			snakeToCamel(),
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
			snakeToCamel(),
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
			camelToSnake(),
		]);

		const response = await axiosInstance.post(
			'/v1/messages/document',
			transformedParams,
		);
		return applyTransform(response.data, [
			snakeToCamel(),
		]);
	}

	/** `PATCH /v1/messages/{messageId}` */
	async function editMessage(
		messageId: string,
		body: string,
	): Promise<MessageEditRawResponse> {
		const response = await axiosInstance.patch(`/v1/messages/${messageId}`, {
			body,
		});
		return applyTransform(response.data, [
			snakeToCamel(),
		]);
	}

	/**
	 * `POST /v1/messages/delete`. Messages the backend did not delete come back
	 * in `skipped` with a reason, the request itself does not fail.
	 */
	async function deleteMessages(
		messageIds: readonly string[],
	): Promise<MessageDeleteRawResponse> {
		const response = await axiosInstance.post('/v1/messages/delete', {
			ids: messageIds,
		});
		return applyTransform(response.data, [
			snakeToCamel(),
		]);
	}

	/** `POST /v1/messages/{messageId}/reaction` */
	async function setReaction(
		messageId: string,
		params: MessageSetReactionParams,
	): Promise<MessageSetReactionRawResponse> {
		const transformedParams = applyTransform(params, [
			camelToSnake(),
		]);

		const response = await axiosInstance.post(
			`/v1/messages/${messageId}/reaction`,
			transformedParams,
		);
		return applyTransform(response.data, [
			snakeToCamel(),
		]);
	}

	return {
		getMessageHistory,
		getLeftThreadMessageHistory,
		sendTextMessage,
		uploadFiles,
		sendDocumentMessage,
		editMessage,
		deleteMessages,
		setReaction,
	};
};
