import type { ServiceConfig } from '../../configs';
import {
	assignModelFields,
	defineHiddenField,
} from '../../shared/utils/entityFields';
import {
	createMessagesService,
	type IMessagesService,
} from '../messagesService';
import type {
	IMessage,
	MessageDeleteResponse,
	MessageEditResponse,
	MessageForwardRequest,
	MessageForwardResponse,
	MessageInteractiveCallbackParams,
	MessageInteractiveCallbackResponse,
	MessageModel,
	MessagePeer,
	MessageRevision,
	MessageSendOptions,
	MessageSetReactionParams,
	MessageSetReactionResponse,
} from '../types/Message.types';

class Message implements IMessage {
	private declare readonly _serviceConfig: ServiceConfig;
	private declare readonly _messagesService: IMessagesService;
	id;
	constructor(
		rawMessage: MessageModel,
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

		const { id, ...rest } = rawMessage;
		assignModelFields(this, rest);
		this.id = id;
	}

	get serviceConfig(): ServiceConfig {
		return this._serviceConfig;
	}

	get messagesService(): IMessagesService {
		return this._messagesService;
	}

	async edit(body: string): Promise<MessageEditResponse> {
		return this.messagesService.editMessage(this.id, {
			body,
		});
	}

	async delete(): Promise<MessageDeleteResponse> {
		return this.messagesService.deleteMessages([
			this.id,
		]);
	}

	async react(
		emoji: string,
		{ sendId }: Pick<MessageSetReactionParams, 'sendId'> = {},
	): Promise<MessageSetReactionResponse> {
		return this.messagesService.setReaction(this.id, {
			emoji,
			sendId,
		});
	}

	async markRead(): Promise<void> {
		return this.messagesService.markRead(this.requireThreadId(), {
			id: this.id,
		});
	}

	async sendInteractiveCallback(
		params: MessageInteractiveCallbackParams,
	): Promise<MessageInteractiveCallbackResponse> {
		return this.messagesService.sendInteractiveCallback(this.id, params);
	}

	async forward(
		to: MessagePeer,
		{
			sendId,
			sendAs,
		}: MessageSendOptions & Pick<MessageForwardRequest, 'sendAs'> = {},
	): Promise<MessageForwardResponse> {
		return this.messagesService.forwardMessages({
			messageIds: [
				this.id,
			],
			to,
			sendId,
			sendAs,
		});
	}

	async fetchRevisions(): Promise<MessageRevision[]> {
		return this.messagesService.fetchMessageRevisions(this.id);
	}

	/** History and socket messages both carry it; a hand-made one may not. */
	private requireThreadId(): string {
		const { threadId } = this as unknown as MessageModel;
		if (!threadId) {
			throw new Error(`Message ${this.id} has no threadId`);
		}
		return threadId;
	}
}

export function createMessage(
	rawMessage: MessageModel,
	{
		serviceConfig,
	}: {
		serviceConfig: ServiceConfig;
	},
): IMessage {
	return new Message(rawMessage, {
		serviceConfig,
	});
}
