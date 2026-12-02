import type { ServiceConfig } from '../../configs';
import { createMessagesService, type IMessagesService } from '../../messages';
import type {
	MessagePeer,
	MessageSendContactParams,
	MessageSendInteractiveParams,
	MessageSendLocationParams,
	MessageSendOptions,
	MessageSendParams,
	MessageSendRawResponse,
	MessageSendResponse,
} from '../../messages/types/Message.types';
import { routeMessageSend } from '../../messages/utils/routeMessageSend';
import { createPeerSenders } from '../../messages/utils/sendToPeer';
import type { ContactModel, IContact } from '../types/Contact.types';

class Contact implements IContact {
	private readonly _serviceConfig: ServiceConfig;
	private readonly _messagesService: IMessagesService;
	readonly sub;
	readonly iss;

	constructor(
		rawContact: ContactModel,
		{
			serviceConfig,
		}: {
			serviceConfig: ServiceConfig;
		},
	) {
		this._serviceConfig = serviceConfig;
		this._messagesService = createMessagesService(serviceConfig);

		const { sub, iss, ...rest } = rawContact;
		Object.assign(this, rest);
		this.sub = sub;
		this.iss = iss;
	}

	async sendMessage(
		params: MessageSendParams,
		options: MessageSendOptions = {},
	): Promise<MessageSendResponse> {
		return routeMessageSend(this.messagesService, this.peer, params, options);
	}

	async sendContact(
		params: MessageSendContactParams,
		options?: MessageSendOptions,
	): Promise<MessageSendRawResponse> {
		return this.peerSenders.sendContact(params, options);
	}

	async sendLocation(
		params: MessageSendLocationParams,
		options?: MessageSendOptions,
	): Promise<MessageSendRawResponse> {
		return this.peerSenders.sendLocation(params, options);
	}

	async sendInteractive(
		params: MessageSendInteractiveParams,
		options?: MessageSendOptions,
	): Promise<MessageSendRawResponse> {
		return this.peerSenders.sendInteractive(params, options);
	}

	private get peerSenders() {
		return createPeerSenders(this.messagesService, this.peer);
	}

	private get peer(): MessagePeer {
		return {
			contact: {
				sub: this.sub,
				iss: this.iss,
			},
		};
	}

	get serviceConfig(): ServiceConfig {
		return this._serviceConfig;
	}

	get messagesService(): IMessagesService {
		return this._messagesService;
	}
}

export function createContact(
	rawContact: ContactModel,
	{
		serviceConfig,
	}: {
		serviceConfig: ServiceConfig;
	},
): IContact {
	return new Contact(rawContact, {
		serviceConfig,
	});
}
