import { isAxiosError } from 'axios';
import isString from 'lodash/isString';

import { ChatMessageFailureCode } from '../enums/ChatMessageFailureCode.enum';
import type { ChatMessageFailure } from '../types/ChatMessage.types';
import { omitUndefined } from './omitUndefined';

const failureCodes = new Set<string>(Object.values(ChatMessageFailureCode));

const toFailureCode = (code: string | undefined): ChatMessageFailureCode =>
	code && failureCodes.has(code)
		? (code as ChatMessageFailureCode)
		: ChatMessageFailureCode.SendFailed;

/**
 * A delivery error as the server reports it, per member (`failures[].error`
 * in history, `error` of `MessageStatus` `failed`), as the message's
 * `failure`. A missing or unknown code is `send_failed`; `message` is the
 * channel's raw text, kept only when there is some.
 */
export const toMessageFailure = (
	error:
		| {
				code?: string;
				message?: string;
		  }
		| undefined,
): ChatMessageFailure =>
	omitUndefined({
		code: toFailureCode(error?.code),
		message: error?.message || undefined,
	});

/** a Webitel API error body: `{ id: 'api.…', detail, code, status }`; unchecked JSON */
interface ApiErrorBody {
	id?: unknown;
	detail?: unknown;
}

/** a value of an error body, when it is a non-empty string */
const textOf = (value: unknown) =>
	isString(value) && value ? value : undefined;

const HTTP_PAYLOAD_TOO_LARGE = 413;
const HTTP_UNPROCESSABLE_ENTITY = 422;

/**
 * A send the server rejected, from the error it threw (ADR 12):
 *
 * - HTTP 413, or error id `api.file_too_large`: `file_too_large`;
 * - HTTP 422 `api.file_rejected`: `send_failed`, with the server's text;
 * - anything else (other statuses, the network, the SDK's own errors):
 *   `send_failed`.
 */
export const toSendFailure = (err: unknown): ChatMessageFailure => {
	if (!isAxiosError<ApiErrorBody>(err)) {
		return {
			code: ChatMessageFailureCode.SendFailed,
		};
	}
	const status = err.response?.status;
	const body = err.response?.data;
	const errorId = typeof body === 'object' ? textOf(body?.id) : undefined;
	if (status === HTTP_PAYLOAD_TOO_LARGE || errorId === 'api.file_too_large') {
		return {
			code: ChatMessageFailureCode.FileTooLarge,
		};
	}
	if (status === HTTP_UNPROCESSABLE_ENTITY && errorId === 'api.file_rejected') {
		return omitUndefined({
			code: ChatMessageFailureCode.SendFailed,
			message: textOf(body?.detail),
		});
	}
	return {
		code: ChatMessageFailureCode.SendFailed,
	};
};
