import { applyTransform } from '@webitel/api-services/api/transformers';

import type { ServiceConfig } from '../../configs';
import { encodePathSegment } from '../../shared/utils/encodePathSegment';
import {
	camelToSnakeKeys,
	snakeToCamelKeys,
} from '../../shared/utils/keysOnlyTransforms';
import type {
	MessageDeleteResponse,
	MessageEditParams,
	MessageEditResponse,
	MessageInteractiveCallbackParams,
	MessageInteractiveCallbackResponse,
	MessageReadParams,
	MessageSendTypingParams,
	MessageSetReactionParams,
	MessageSetReactionResponse,
} from '../types/Message.types';

/**
 * Actions on existing messages and threads: edit, delete, react, read,
 * typing, interactive callbacks.
 * @see webitel-im-api-gateway-v1-message
 */
interface IMessageActionsApiService {
	editMessage: (
		messageId: string,
		params: MessageEditParams,
	) => Promise<MessageEditResponse>;
	deleteMessages: (messageIds: string[]) => Promise<MessageDeleteResponse>;
	setReaction: (
		messageId: string,
		params: MessageSetReactionParams,
	) => Promise<MessageSetReactionResponse>;
	markRead: (threadId: string, params: MessageReadParams) => Promise<void>;
	sendTyping: (
		threadId: string,
		params: MessageSendTypingParams,
	) => Promise<void>;
	sendInteractiveCallback: (
		messageId: string,
		params: MessageInteractiveCallbackParams,
	) => Promise<MessageInteractiveCallbackResponse>;
}

export const getMessageActionsService = ({
	axiosInstance,
}: ServiceConfig): IMessageActionsApiService => ({
	/** `PATCH /v1/messages/{id}`; only the sender or authorized users may edit */
	editMessage: async (messageId, params) => {
		const response = await axiosInstance.patch(
			`/v1/messages/${encodePathSegment(messageId)}`,
			applyTransform(params, [
				camelToSnakeKeys(),
			]),
		);
		return applyTransform(response.data, [
			snakeToCamelKeys(),
		]);
	},

	/**
	 * `POST /v1/messages/delete`: the caller's own messages in an active chat.
	 * Best-effort: the response lists what was deleted and what was skipped.
	 */
	deleteMessages: async (messageIds) => {
		const response = await axiosInstance.post(
			'/v1/messages/delete',
			applyTransform(
				{
					ids: messageIds,
				},
				[
					camelToSnakeKeys(),
				],
			),
		);
		return applyTransform(response.data, [
			snakeToCamelKeys(),
		]);
	},

	/** `POST /v1/messages/{id}/reaction`; `emoji: ''` clears the caller's reaction */
	setReaction: async (messageId, params) => {
		const response = await axiosInstance.post(
			`/v1/messages/${encodePathSegment(messageId)}/reaction`,
			applyTransform(params, [
				camelToSnakeKeys(),
			]),
		);
		return applyTransform(response.data, [
			snakeToCamelKeys(),
		]);
	},

	/**
	 * `POST /v1/threads/{threadId}/read`: the thread is read up to the message
	 * (inclusive), or up to `upToSeq`, which wins when both are set. The read
	 * position only moves forward.
	 */
	markRead: async (threadId, params) => {
		await axiosInstance.post(
			`/v1/threads/${encodePathSegment(threadId)}/read`,
			applyTransform(params, [
				camelToSnakeKeys(),
			]),
		);
	},

	/**
	 * `POST /v1/threads/{threadId}/typing`: real-time only, never stored or
	 * pushed. The typing member is the caller.
	 */
	sendTyping: async (threadId, params) => {
		await axiosInstance.post(
			`/v1/threads/${encodePathSegment(threadId)}/typing`,
			applyTransform(params, [
				camelToSnakeKeys(),
			]),
		);
	},

	/** `POST /v1/messages/interactive/{messageId}/callback`: a button was pressed */
	sendInteractiveCallback: async (messageId, params) => {
		const response = await axiosInstance.post(
			`/v1/messages/interactive/${encodePathSegment(messageId)}/callback`,
			applyTransform(params, [
				camelToSnakeKeys(),
			]),
		);
		return applyTransform(response.data, [
			snakeToCamelKeys(),
		]);
	},
});
