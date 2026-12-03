import { MessageAttachmentType } from '../../messages/enums/MessageAttachmentType.enum';
import type { MessageSendParams } from '../../messages/types/Message.types';
import type { ChatMessage, ChatMessageType } from '../types/ChatMessage.types';

const attachmentTypes: Record<MessageAttachmentType, ChatMessageType> = {
	[MessageAttachmentType.Images]: 'image',
	[MessageAttachmentType.Documents]: 'document',
};

/**
 * What the caller is sending, as a `ChatMessage` to show before the server
 * confirms it: `toChatMessage` reads what the server sent, this reads the
 * send params. Its `id` is the `sendId` until the server's message replaces it.
 */
export const toPendingMessage = (
	params: MessageSendParams,
	{
		threadId,
		sendId,
		createdAt = Date.now(),
	}: {
		threadId: string;
		sendId: string;
		createdAt?: number;
	},
): ChatMessage & {
	sendId: string;
} => ({
	id: sendId,
	sendId,
	threadId,
	type: params.attachments ? attachmentTypes[params.attachments.type] : 'text',
	body: params.body ?? '',
	createdAt,
});
