import type { IMessagesService } from '../messagesService';
import type {
	IMessageSender,
	MessagePeer,
	MessageSendOptions,
} from '../types/Message.types';

/**
 * The `IMessageSender` methods beyond `sendMessage`, bound to one peer: the
 * peer is the target, `sendId` comes from the options.
 */
export const createPeerSenders = (
	messagesService: IMessagesService,
	to: MessagePeer,
): Omit<IMessageSender, 'sendMessage'> => ({
	sendContact: (params, { sendId }: MessageSendOptions = {}) =>
		messagesService.sendContactMessage({
			...params,
			to,
			sendId,
		}),
	sendLocation: (params, { sendId }: MessageSendOptions = {}) =>
		messagesService.sendLocationMessage({
			...params,
			to,
			sendId,
		}),
	sendInteractive: (params, { sendId }: MessageSendOptions = {}) =>
		messagesService.sendInteractiveMessage({
			...params,
			to,
			sendId,
		}),
});
