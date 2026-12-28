import { AxiosError, AxiosHeaders } from 'axios';
import { describe, expect, it } from 'vitest';

import { createMessage } from '../../messages/classes/Message.class';
import { MessageUploadError } from '../../messages/classes/MessageUploadError.class';
import type { MessageModel } from '../../messages/types/Message.types';
import { testServiceConfig } from '../../shared/__tests__/helpers/restTestUtils';
import { ChatsSocketMessage } from '../../socket/enums/ChatsSocketMessage.enum';
import { ChatMessageFailureCode } from '../enums/ChatMessageFailureCode.enum';
import { TimelineAction } from '../enums/TimelineAction.enum';
import {
	applyActionResult,
	applyHistoryPage,
	applySocketEvent,
	applyUpdates,
	createTimelineState,
} from '../state/threadTimelineState';
import type { ChatMessage } from '../types/ChatMessage.types';
import type { ThreadTimelineState } from '../types/ThreadTimelineState.types';
import { toChatMessage } from '../utils/toChatMessage';
import { toMessageFailure, toSendFailure } from '../utils/toMessageFailure';
import { peer, socketMessage } from './helpers/fixtures';

const chat = ({
	id,
	seq,
	...extra
}: Partial<ChatMessage> & {
	id: string;
	seq: number;
}) =>
	({
		id,
		threadId: 't-1',
		seq,
		type: 'text',
		body: `body ${id}`,
		createdAt: seq * 1000,
		...extra,
	}) as ChatMessage;

const withHistory = (...messages: ChatMessage[]) =>
	applyHistoryPage(createTimelineState('t-1'), messages, {
		hasOlder: false,
	});

const statusFailed = ({
	messageId,
	error,
}: {
	messageId: string;
	error?: {
		code: string;
		message: string;
	};
}) => ({
	name: ChatsSocketMessage.MessageStatus,
	payload: {
		threadId: 't-1',
		status: 'failed' as const,
		member: peer(),
		messageId,
		occurredAt: 1,
		...(error && {
			error,
		}),
	},
});

const messageById = ({
	state,
	messageId,
}: {
	state: ThreadTimelineState;
	messageId: string;
}) => state.messages.find(({ id }) => id === messageId);

/** what axios rejects with for an HTTP error response */
const httpError = ({ status, data }: { status: number; data?: unknown }) =>
	new AxiosError(
		`Request failed with status code ${status}`,
		AxiosError.ERR_BAD_REQUEST,
		undefined,
		undefined,
		{
			status,
			statusText: '',
			data,
			headers: {},
			config: {
				headers: new AxiosHeaders(),
			},
		},
	);

describe('toMessageFailure', () => {
	/** the backend's list (WS-144), as `DeliveryError.code` documents it */
	const backendCodes: ChatMessageFailureCode[] = [
		'file_too_large',
		'file_unavailable',
		'unsupported_media',
		'recipient_unavailable',
		'channel_unavailable',
		'send_failed',
	];

	it("has the backend's codes and the SDK's two upload codes as the enum's values", () => {
		expect(Object.values(ChatMessageFailureCode).sort()).toEqual(
			[
				...backendCodes,
				'file_rejected',
				'upload_failed',
			].sort(),
		);
	});

	it.each(
		backendCodes,
	)('keeps the known code %s with the channel text', (code) => {
		expect(
			toMessageFailure({
				code,
				message: 'raw channel text',
			}),
		).toEqual({
			code,
			message: 'raw channel text',
		});
	});

	it('reads an unknown or missing code as send_failed, and drops an empty text', () => {
		expect(
			toMessageFailure({
				code: 'quota_exceeded',
				message: 'limit hit',
			}),
		).toEqual({
			code: 'send_failed',
			message: 'limit hit',
		});
		expect(
			toMessageFailure({
				code: 'recipient_unavailable',
				message: '',
			}),
		).toEqual({
			code: 'recipient_unavailable',
		});
		expect(toMessageFailure(undefined)).toEqual({
			code: 'send_failed',
		});
	});
});

describe('toSendFailure', () => {
	it('reads HTTP 413 or the api.file_too_large id as file_too_large', () => {
		expect(
			toSendFailure(
				httpError({
					status: 413,
				}),
			),
		).toEqual({
			code: 'file_too_large',
		});
		expect(
			toSendFailure(
				httpError({
					status: 413,
					data: '<html>Too Large</html>',
				}),
			),
		).toEqual({
			code: 'file_too_large',
		});
		expect(
			toSendFailure(
				httpError({
					status: 400,
					data: {
						id: 'api.file_too_large',
						detail: 'max 20 MB',
					},
				}),
			),
		).toEqual({
			code: 'file_too_large',
		});
	});

	it('reads HTTP 422 api.file_rejected as file_rejected with the server text', () => {
		expect(
			toSendFailure(
				httpError({
					status: 422,
					data: {
						id: 'api.file_rejected',
						detail: 'executable files are not allowed',
					},
				}),
			),
		).toEqual({
			code: 'file_rejected',
			message: 'executable files are not allowed',
		});
		for (const detail of [
			undefined,
			'',
			{
				reason: 'not a string',
			},
		]) {
			expect(
				toSendFailure(
					httpError({
						status: 422,
						data: {
							id: 'api.file_rejected',
							detail,
						},
					}),
				),
			).toEqual({
				code: 'file_rejected',
			});
		}
	});

	it('reads anything else as send_failed without a text', () => {
		const otherErrors = [
			httpError({
				status: 422,
				data: {
					id: 'api.validation',
					detail: 'body is required',
				},
			}),
			httpError({
				status: 500,
				data: {
					id: 'api.internal',
					detail: 'db down',
				},
			}),
			new AxiosError('Network Error', AxiosError.ERR_NETWORK),
			new Error('offline'),
			'string thrown',
			undefined,
		];
		for (const err of otherErrors) {
			expect(toSendFailure(err)).toEqual({
				code: 'send_failed',
			});
		}
	});
});

describe('toSendFailure of files that did not upload', () => {
	const uploadFailed = (cause: unknown) =>
		toSendFailure(new MessageUploadError(cause));

	it('reads 413 or api.file_too_large as file_too_large', () => {
		expect(
			uploadFailed(
				httpError({
					status: 413,
				}),
			),
		).toEqual({
			code: 'file_too_large',
		});
	});

	it('reads 422 and 403 as file_rejected, with the server text', () => {
		expect(
			uploadFailed(
				httpError({
					status: 422,
					data: {
						id: 'api.file_rejected',
						detail: 'File is not allowed by the domain policy',
					},
				}),
			),
		).toEqual({
			code: 'file_rejected',
			message: 'File is not allowed by the domain policy',
		});
		expect(
			uploadFailed(
				httpError({
					status: 403,
					data: {
						id: 'api.forbidden',
						detail: 'File is blocked by the antivirus check',
					},
				}),
			),
		).toEqual({
			code: 'file_rejected',
			message: 'File is blocked by the antivirus check',
		});
	});

	it('reads anything else as upload_failed', () => {
		for (const cause of [
			httpError({
				status: 500,
				data: {
					id: 'api.upload_not_stored',
				},
			}),
			httpError({
				status: 409,
			}),
			new AxiosError('Network Error', AxiosError.ERR_NETWORK),
			new Error('No uploadId for a.pdf'),
		]) {
			expect(uploadFailed(cause)).toEqual({
				code: 'upload_failed',
			});
		}
	});

	it('keeps a 403 of the send itself, its files uploaded, as send_failed', () => {
		expect(
			toSendFailure(
				httpError({
					status: 403,
				}),
			),
		).toEqual({
			code: 'send_failed',
		});
	});
});

describe('failure from REST history', () => {
	const restMessage = (failures?: MessageModel['failures']) =>
		({
			id: 'm-1',
			threadId: 't-1',
			body: 'hi',
			type: 1,
			seq: '1',
			createdAt: '1000',
			failures,
		}) as MessageModel;

	it("takes the first member's error", () => {
		expect(
			toChatMessage(
				restMessage([
					{
						error: {
							code: 'recipient_unavailable',
							message: 'bot was blocked by the user',
						},
						member: {
							id: 'mem-2',
						},
					},
					{
						error: {
							code: 'channel_unavailable',
						},
						member: {
							id: 'mem-3',
						},
					},
				]),
			),
		).toMatchObject({
			status: 'failed',
			failure: {
				code: 'recipient_unavailable',
				message: 'bot was blocked by the user',
			},
		});
	});

	it('maps an unknown or missing error to send_failed', () => {
		expect(
			toChatMessage(
				restMessage([
					{
						error: {
							code: 'something_new',
						},
					},
				]),
			).failure,
		).toEqual({
			code: 'send_failed',
		});
		expect(
			toChatMessage(
				restMessage([
					{},
				]),
			).failure,
		).toEqual({
			code: 'send_failed',
		});
	});

	it('has no failure on a deleted message', () => {
		const message = toChatMessage({
			...restMessage([
				{
					error: {
						code: 'recipient_unavailable',
					},
				},
			]),
			deleted: true,
		});
		expect(message.deleted).toBe(true);
		expect(message.status).toBeUndefined();
		expect('failure' in message).toBe(false);
	});

	it('has no failure on a message without failures', () => {
		const message = toChatMessage(restMessage([]));
		expect(message.status).toBeUndefined();
		expect('failure' in message).toBe(false);
	});
});

describe('failure from catch-up', () => {
	it("takes the updated message's failures, and clears a reported one", () => {
		const serviceConfig = testServiceConfig();
		const updated = (failures?: MessageModel['failures']) =>
			createMessage(
				{
					id: 'm-1',
					threadId: 't-1',
					body: 'body m-1',
					type: 1,
					seq: '1',
					createdAt: '1000',
					failures,
				} as MessageModel,
				{
					serviceConfig,
				},
			);

		const failed = applyUpdates(
			withHistory(
				chat({
					id: 'm-1',
					seq: 1,
				}),
			),
			{
				threadId: 't-1',
				messages: [
					updated([
						{
							error: {
								code: 'file_unavailable',
								message: 'media url expired',
							},
						},
					]),
				],
			},
		);
		expect(failed.messages[0]).toMatchObject({
			status: 'failed',
			failure: {
				code: 'file_unavailable',
				message: 'media url expired',
			},
		});

		const delivered = applyUpdates(failed, {
			threadId: 't-1',
			messages: [
				updated(),
			],
		});
		expect(delivered.messages[0].status).toBeUndefined();
		expect('failure' in delivered.messages[0]).toBe(false);
	});
});

describe('failure from the socket', () => {
	it("sets MessageStatus failed's error, unknown codes as send_failed", () => {
		let state = withHistory(
			chat({
				id: 'm-1',
				seq: 1,
			}),
			chat({
				id: 'm-2',
				seq: 2,
			}),
		);
		state = applySocketEvent(
			state,
			statusFailed({
				messageId: 'm-1',
				error: {
					code: 'unsupported_media',
					message: 'sticker not supported',
				},
			}),
		);
		state = applySocketEvent(
			state,
			statusFailed({
				messageId: 'm-2',
				error: {
					code: 'brand_new_code',
					message: 'whatever',
				},
			}),
		);

		expect(
			messageById({
				state,
				messageId: 'm-1',
			}),
		).toMatchObject({
			status: 'failed',
			failure: {
				code: 'unsupported_media',
				message: 'sticker not supported',
			},
		});
		expect(
			messageById({
				state,
				messageId: 'm-2',
			})?.failure,
		).toEqual({
			code: 'send_failed',
			message: 'whatever',
		});
	});

	it('reads a failed event without an error as send_failed', () => {
		const state = applySocketEvent(
			withHistory(
				chat({
					id: 'm-1',
					seq: 1,
				}),
			),
			statusFailed({
				messageId: 'm-1',
			}),
		);
		expect(state.messages[0].failure).toEqual({
			code: 'send_failed',
		});
	});

	it("shows the newest member's reason", () => {
		let state = withHistory(
			chat({
				id: 'm-1',
				seq: 1,
			}),
		);
		state = applySocketEvent(
			state,
			statusFailed({
				messageId: 'm-1',
				error: {
					code: 'recipient_unavailable',
					message: 'left',
				},
			}),
		);
		state = applySocketEvent(
			state,
			statusFailed({
				messageId: 'm-1',
				error: {
					code: 'channel_unavailable',
					message: 'timeout',
				},
			}),
		);
		expect(state.messages[0].failure).toEqual({
			code: 'channel_unavailable',
			message: 'timeout',
		});
	});
});

describe('failure of a rejected send', () => {
	const sending = () =>
		applyActionResult(createTimelineState('t-1'), {
			action: TimelineAction.Send,
			message: {
				...chat({
					id: 'local-1',
					seq: 0,
				}),
				seq: undefined,
				sendId: 'local-1',
			},
		});

	it('sets the failure the result carries', () => {
		const state = applyActionResult(sending(), {
			action: TimelineAction.SendFailed,
			sendId: 'local-1',
			failure: {
				code: 'file_too_large',
			},
		});
		expect(state.messages[0]).toMatchObject({
			status: 'failed',
			failure: {
				code: 'file_too_large',
			},
		});
	});

	it('is send_failed when the result carries none', () => {
		const state = applyActionResult(sending(), {
			action: TimelineAction.SendFailed,
			sendId: 'local-1',
		});
		expect(state.messages[0].failure).toEqual({
			code: 'send_failed',
		});
	});
});

describe('failure cleared on confirm', () => {
	const failedOnServer = () =>
		applySocketEvent(
			withHistory(
				chat({
					id: 'm-1',
					seq: 1,
				}),
			),
			statusFailed({
				messageId: 'm-1',
				error: {
					code: 'recipient_unavailable',
					message: 'blocked',
				},
			}),
		);

	it('goes with status when the history copy has no failures', () => {
		const state = applyHistoryPage(failedOnServer(), [
			chat({
				id: 'm-1',
				seq: 1,
			}),
		]);
		expect(state.messages[0].status).toBeUndefined();
		expect('failure' in state.messages[0]).toBe(false);
	});

	it('stays through a socket copy, which cannot tell', () => {
		const state = applySocketEvent(failedOnServer(), {
			name: ChatsSocketMessage.ThreadMessage,
			payload: socketMessage('m-1', 1),
		});
		expect(state.messages[0]).toMatchObject({
			status: 'failed',
			failure: {
				code: 'recipient_unavailable',
				message: 'blocked',
			},
		});
	});

	it('goes when the socket copy confirms an unsent message', () => {
		const rejected = applyActionResult(
			applyActionResult(createTimelineState('t-1'), {
				action: TimelineAction.Send,
				message: {
					...chat({
						id: 'local-1',
						seq: 0,
					}),
					seq: undefined,
					sendId: 'local-1',
				},
			}),
			{
				action: TimelineAction.SendFailed,
				sendId: 'local-1',
				failure: {
					code: 'send_failed',
				},
			},
		);
		const state = applySocketEvent(rejected, {
			name: ChatsSocketMessage.ThreadMessage,
			payload: socketMessage('m-1', 1, {
				sendId: 'local-1',
			}),
		});
		expect(state.messages[0].id).toBe('m-1');
		expect(state.messages[0].status).toBeUndefined();
		expect('failure' in state.messages[0]).toBe(false);
	});

	it('goes with status even when the shown copy has a newer edit', () => {
		const edited = applySocketEvent(
			applySocketEvent(
				withHistory(
					chat({
						id: 'm-1',
						seq: 1,
					}),
				),
				{
					name: ChatsSocketMessage.MessageEdited,
					payload: {
						id: 'm-1',
						threadId: 't-1',
						body: 'edited',
						version: 2,
					} as never,
				},
			),
			statusFailed({
				messageId: 'm-1',
				error: {
					code: 'send_failed',
					message: 'x',
				},
			}),
		);
		const state = applyHistoryPage(edited, [
			chat({
				id: 'm-1',
				seq: 1,
			}),
		]);
		expect(state.messages[0].body).toBe('edited');
		expect(state.messages[0].status).toBeUndefined();
		expect('failure' in state.messages[0]).toBe(false);
	});

	it("takes an older-version copy's failure, keeping the newer edit", () => {
		const edited = applySocketEvent(
			withHistory(
				chat({
					id: 'm-1',
					seq: 1,
				}),
			),
			{
				name: ChatsSocketMessage.MessageEdited,
				payload: {
					id: 'm-1',
					threadId: 't-1',
					body: 'edited',
					version: 2,
				} as never,
			},
		);
		const state = applyHistoryPage(edited, [
			chat({
				id: 'm-1',
				seq: 1,
				status: 'failed',
				failure: {
					code: 'channel_unavailable',
				},
			}),
		]);
		expect(state.messages[0]).toMatchObject({
			body: 'edited',
			status: 'failed',
			failure: {
				code: 'channel_unavailable',
			},
		});
	});

	it("stays when the server's copy still has failures", () => {
		const state = applyHistoryPage(failedOnServer(), [
			chat({
				id: 'm-1',
				seq: 1,
				status: 'failed',
				failure: {
					code: 'channel_unavailable',
				},
			}),
		]);
		expect(state.messages[0]).toMatchObject({
			status: 'failed',
			failure: {
				code: 'channel_unavailable',
			},
		});
	});
});

describe('failure of a deleted message', () => {
	it('goes when the message becomes a tombstone', () => {
		const failed = applySocketEvent(
			withHistory(
				chat({
					id: 'm-1',
					seq: 1,
				}),
			),
			statusFailed({
				messageId: 'm-1',
				error: {
					code: 'recipient_unavailable',
					message: 'blocked',
				},
			}),
		);
		const state = applySocketEvent(failed, {
			name: ChatsSocketMessage.MessageDeleted,
			payload: {
				id: 'm-1',
				threadId: 't-1',
				deletedBy: peer(),
				createdAt: 1000,
				deletedAt: 2000,
			},
		});
		expect(state.messages[0]).toMatchObject({
			deleted: true,
			deletedAt: 2000,
		});
		expect(state.messages[0].status).toBeUndefined();
		expect('failure' in state.messages[0]).toBe(false);
	});
});
