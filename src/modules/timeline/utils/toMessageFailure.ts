import { isAxiosError } from 'axios';
import isEmpty from 'lodash/isEmpty';
import isObject from 'lodash/isObject';
import isString from 'lodash/isString';

import { MessageUploadError } from '../../messages/classes/MessageUploadError.class';
import { ChatMessageFailureCode } from '../enums/ChatMessageFailureCode.enum';
import type { ChatMessageFailure } from '../types/ChatMessage.types';
import { omitUndefined } from './omitUndefined';

const failureCodes = new Set<string>(Object.values(ChatMessageFailureCode));

/** `value` when it is a non-empty string; raw error text is unchecked JSON */
const textOf = (value: unknown) =>
	isString(value) && !isEmpty(value) ? value : undefined;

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
		message: textOf(error?.message),
	});

/** a Webitel API error body: `{ id: 'api.…', detail, code, status }`; unchecked JSON */
interface ApiErrorBody {
	id?: unknown;
	detail?: unknown;
}

const HTTP_FORBIDDEN = 403;
const HTTP_PAYLOAD_TOO_LARGE = 413;
const HTTP_UNPROCESSABLE_ENTITY = 422;

/** what the server answered to a failed request; none when it did not answer */
interface ServerAnswer {
	status: number | undefined;
	errorId: string | undefined;
	detail: string | undefined;
}

const readServerAnswer = (err: unknown): ServerAnswer | undefined => {
	if (!isAxiosError<ApiErrorBody>(err)) return undefined;
	// a proxy may answer with text or nothing instead of the JSON body
	const body = isObject(err.response?.data) ? err.response.data : undefined;
	return {
		status: err.response?.status,
		errorId: textOf(body?.id),
		detail: textOf(body?.detail),
	};
};

const isTooLarge = (answer: ServerAnswer | undefined) =>
	answer?.status === HTTP_PAYLOAD_TOO_LARGE ||
	answer?.errorId === 'api.file_too_large';

/** The files of a send did not upload: refused by the server, or not got there. */
const toUploadFailure = (cause: unknown): ChatMessageFailure => {
	const answer = readServerAnswer(cause);
	if (isTooLarge(answer)) {
		return {
			code: ChatMessageFailureCode.FileTooLarge,
		};
	}
	// the storage refuses a file it won't keep with 422 (type or size) or
	// 403 (the antivirus, or its rights): no code tells which
	if (
		answer?.status === HTTP_UNPROCESSABLE_ENTITY ||
		answer?.status === HTTP_FORBIDDEN
	) {
		return omitUndefined({
			code: ChatMessageFailureCode.FileRejected,
			message: answer.detail,
		});
	}
	return {
		code: ChatMessageFailureCode.UploadFailed,
	};
};

/** The send itself failed: its files, if any, were uploaded. */
const toRejectedSend = (err: unknown): ChatMessageFailure => {
	const answer = readServerAnswer(err);
	if (isTooLarge(answer)) {
		return {
			code: ChatMessageFailureCode.FileTooLarge,
		};
	}
	if (
		answer?.status === HTTP_UNPROCESSABLE_ENTITY &&
		answer.errorId === 'api.file_rejected'
	) {
		return omitUndefined({
			code: ChatMessageFailureCode.FileRejected,
			message: answer.detail,
		});
	}
	return {
		code: ChatMessageFailureCode.SendFailed,
	};
};

/**
 * Why a send failed, from the error it threw (ADR 12).
 *
 * Its files did not upload (`MessageUploadError`):
 * - HTTP 413, or error id `api.file_too_large`: `file_too_large`;
 * - HTTP 422 or 403: `file_rejected`, with the server's text;
 * - anything else (the network, a server error): `upload_failed`.
 *
 * The send itself failed:
 * - HTTP 413, or error id `api.file_too_large`: `file_too_large`;
 * - HTTP 422 `api.file_rejected`: `file_rejected`, with the server's text;
 * - anything else (other statuses, the network, the SDK's own errors):
 *   `send_failed`.
 */
export const toSendFailure = (err: unknown): ChatMessageFailure => {
	if (err instanceof MessageUploadError) return toUploadFailure(err.cause);
	return toRejectedSend(err);
};
