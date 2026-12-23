import type { WebitelImApiGatewayV1Peer as MessagePeer } from '@webitel/api-services/gen/models';

import { MessageAttachmentType } from '../enums/MessageAttachmentType.enum';
import type { IMessagesService } from '../messagesService';
import type {
	MessageSendFiles,
	MessageSendOptions,
	MessageSendParams,
	MessageSendResponse,
} from '../types/Message.types';

/** the attachment's files, uploaded or by reference, without its `type` */
const filesOf = ({
	files,
	uploaded,
}: NonNullable<MessageSendParams['attachments']>): MessageSendFiles =>
	uploaded
		? {
				uploaded,
			}
		: {
				files: files ?? [],
			};

export async function routeMessageSend(
	messagesService: IMessagesService,
	to: MessagePeer,
	{ body, attachments, replyToMessageId, retryOf }: MessageSendParams,
	{ sendId, onProgress, onUploaded, signal }: MessageSendOptions = {},
): Promise<MessageSendResponse> {
	const upload = {
		...(onProgress && {
			onProgress,
		}),
		...(onUploaded && {
			onUploaded,
		}),
		...(signal && {
			signal,
		}),
	};
	const common = {
		sendId,
		to,
		...(replyToMessageId && {
			replyToMessageId,
		}),
		...(retryOf && {
			retryOf,
		}),
	};
	switch (attachments?.type) {
		case MessageAttachmentType.Images:
			return messagesService.sendImageMessage({
				...common,
				...filesOf(attachments),
				...upload,
				body,
			});
		case MessageAttachmentType.Documents:
			return messagesService.sendDocumentMessage({
				...common,
				...filesOf(attachments),
				...upload,
				body,
			});
		default:
			return messagesService.sendTextMessage({
				...common,
				body: body ?? '',
			});
	}
}
