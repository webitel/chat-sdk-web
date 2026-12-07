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
import {
	assignModelFields,
	defineHiddenField,
} from '../../shared/utils/entityFields';

class Contact implements IContact {
	private declare readonly _serviceConfig: ServiceConfig;
	private declare readonly _messagesService: IMessagesService;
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
		defineHiddenField(this, '_serviceConfig', serviceConfig);
		defineHiddenField(
			this,
			'_messagesService',
			createMessagesService(serviceConfig),
		);

		const { sub, iss, ...rest } = rawContact;
		assignModelFields(this, rest);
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
