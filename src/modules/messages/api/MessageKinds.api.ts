import { applyTransform } from '@webitel/api-services/api/transformers';

import type { ServiceConfig } from '../../configs';
import {
	camelToSnakeKeys,
	snakeToCamelKeys,
} from '../../shared/utils/keysOnlyTransforms';
import type {
	MessageForwardRequest,
	MessageForwardResponse,
	MessageSendContactRequest,
	MessageSendInteractiveRequest,
	MessageSendInternalNoteRequest,
	MessageSendLocationRequest,
	MessageSendRawResponse,
} from '../types/Message.types';

/**
 * Messages beyond text and files: contact cards, locations, interactive
 * messages, internal notes, and forwarding.
 * @see webitel-im-api-gateway-v1-message
 */
interface IMessageKindsApiService {
	sendContactMessage: (
		params: MessageSendContactRequest,
	) => Promise<MessageSendRawResponse>;
	sendLocationMessage: (
		params: MessageSendLocationRequest,
	) => Promise<MessageSendRawResponse>;
	sendInteractiveMessage: (
		params: MessageSendInteractiveRequest,
	) => Promise<MessageSendRawResponse>;
	sendInternalNote: (
		params: MessageSendInternalNoteRequest,
	) => Promise<MessageSendRawResponse>;
	forwardMessages: (
		params: MessageForwardRequest,
	) => Promise<MessageForwardResponse>;
}

/** `metadata` is the sender's own key/value data: sent as given. */
const toRequest = (params: object) =>
	applyTransform(params, [
		camelToSnakeKeys({
			stopPaths: [
				'metadata',
			],
		}),
	]);

export const getMessageKindsService = ({
	axiosInstance,
}: ServiceConfig): IMessageKindsApiService => {
	const post = async (url: string, params: object) => {
		const response = await axiosInstance.post(url, toRequest(params));
		return applyTransform(response.data, [
			snakeToCamelKeys(),
		]);
	};

	return {
		/** `POST /v1/messages/contact`: a contact card */
		sendContactMessage: (params) => post('/v1/messages/contact', params),
		/** `POST /v1/messages/location`: a point on the map */
		sendLocationMessage: (params) => post('/v1/messages/location', params),
		/** `POST /v1/messages/interactive`: buttons, lists, CTA */
		sendInteractiveMessage: (params) =>
			post('/v1/messages/interactive', params),
		/**
		 * `POST /v1/messages/internal`: visible to Webitel users only; never
		 * delivered to the client or to an external messenger
		 */
		sendInternalNote: (params) => post('/v1/messages/internal', params),
		/**
		 * `POST /v1/messages/forward`: copies into a direct chat with `to`, each
		 * stamped with its original author. Best-effort: see `skipped`.
		 */
		forwardMessages: (params) => post('/v1/messages/forward', params),
	};
};
