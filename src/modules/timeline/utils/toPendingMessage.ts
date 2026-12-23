import castArray from 'lodash/castArray';

import { MessageAttachmentType } from '../../messages/enums/MessageAttachmentType.enum';
import type {
	MessageSendContactParams,
	MessageSendLocationParams,
	MessageSendParams,
} from '../../messages/types/Message.types';
import type { ChatMessage } from '../types/ChatMessage.types';
import { isRetryableType } from './canRetryMessage';
import { createPendingObjectUrl } from './pendingObjectUrls';

/** A send the timeline shows before the server confirms it, and can repeat. */
export type TimelineSend =
	| {
			kind: 'message';
			params: MessageSendParams;
	  }
	| {
			kind: 'location';
			params: MessageSendLocationParams;
	  }
	| {
			kind: 'contact';
			params: MessageSendContactParams;
	  };

/** the quoted message as a reply shows it; the server's copy brings its own */
const toReplyTo = (quoted: ChatMessage): ChatMessage['replyTo'] => ({
	messageId: quoted.id,
	senderId: quoted.sender?.id,
	sender: quoted.sender,
	type: quoted.type,
	body: quoted.body.slice(0, 256),
	createdAt: quoted.createdAt,
	isDeleted: quoted.deleted,
});

/**
 * what a message send shows: the files by name, as far as the params tell;
 * a file uploaded now also by an object url (ADR 13), which the timeline revokes
 */
const messageContent = ({
	body,
	attachments,
}: MessageSendParams): Partial<ChatMessage> => {
	if (!attachments) {
		return {
			type: 'text',
			body: body ?? '',
		};
	}
	const files = attachments.uploaded
		? attachments.uploaded.map(({ id, fileName, mimeType, sizeBytes }) => ({
				id,
				name: fileName,
				mime: mimeType,
				size: sizeBytes === undefined ? undefined : Number(sizeBytes),
			}))
		: castArray(attachments.files ?? []).map((file) => {
				const url = createPendingObjectUrl(file);
				return {
					name: file.name,
					mime: file.type,
					size: file.size,
					...(url && {
						url,
					}),
				};
			});
	return attachments.type === MessageAttachmentType.Images
		? {
				type: 'image',
				body: body ?? '',
				images: files.map(({ size: _size, ...image }) => image),
			}
		: {
				type: 'document',
				body: body ?? '',
				documents: files,
			};
};

const content = (send: TimelineSend): Partial<ChatMessage> => {
	switch (send.kind) {
		case 'location': {
			const { latitude, longitude, name, address } = send.params;
			return {
				type: 'location',
				body: '',
				location: {
					latitude,
					longitude,
					name,
					address,
				},
			};
		}
		case 'contact': {
			const { name, phoneNumber, email } = send.params;
			return {
				type: 'contact',
				body: '',
				contact: {
					name,
					phone: phoneNumber,
					email,
				},
			};
		}
		default:
			return messageContent(send.params);
	}
};

/**
 * What the caller is sending, as a `ChatMessage` to show before the server
 * confirms it: `toChatMessage` reads what the server sent, this reads the
 * send. Its `id` is the `sendId` until the server's message replaces it.
 * `quoted` is the shown message a reply quotes.
 */
export const toPendingMessage = (
	send: TimelineSend,
	{
		threadId,
		sendId,
		createdAt = Date.now(),
		quoted,
	}: {
		threadId: string;
		sendId: string;
		createdAt?: number;
		quoted?: ChatMessage;
	},
): ChatMessage & {
	sendId: string;
} =>
	({
		id: sendId,
		sendId,
		threadId,
		createdAt,
		...content(send),
		...(quoted && {
			replyTo: toReplyTo(quoted),
		}),
	}) as ChatMessage & {
		sendId: string;
	};

/**
 * A message the server could not deliver, as the send that repeats it with
 * `retryOf`: the same content, files by their storage ids (no upload).
 * Throws for a kind the timeline does not send (interactive, system): the
 * types `isRetryableType` (and `canRetryMessage`) accept, each mapped below.
 */
export const toRetrySend = (message: ChatMessage): TimelineSend => {
	const { type } = message;
	if (!isRetryableType(type)) {
		throw new Error(`A message of type ${type} cannot be retried`);
	}
	const reply = message.replyTo?.messageId
		? {
				replyToMessageId: message.replyTo.messageId,
			}
		: {};
	const retryOf = message.id;
	switch (type) {
		case 'text':
			return {
				kind: 'message',
				params: {
					body: message.body,
					...reply,
					retryOf,
				},
			};
		case 'image':
		case 'document': {
			const files =
				(type === 'image' ? message.images : message.documents) ?? [];
			return {
				kind: 'message',
				params: {
					body: message.body || undefined,
					attachments: {
						type:
							type === 'image'
								? MessageAttachmentType.Images
								: MessageAttachmentType.Documents,
						uploaded: files.map((file) => ({
							id: file.id,
							fileName: file.name,
							mimeType: file.mime,
							sizeBytes:
								'size' in file && file.size !== undefined
									? String(file.size)
									: undefined,
						})),
					},
					...reply,
					retryOf,
				},
			};
		}
		case 'location':
			return {
				kind: 'location',
				params: {
					...message.location,
					...reply,
					retryOf,
				},
			};
		case 'contact':
			return {
				kind: 'contact',
				params: {
					name: message.contact?.name,
					phoneNumber: message.contact?.phone,
					email: message.contact?.email,
					...reply,
					retryOf,
				},
			};
		default: {
			// every retryable type has a case: a new one fails to compile here
			const unmapped: never = type;
			throw new Error(`A message of type ${unmapped} cannot be retried`);
		}
	}
};
