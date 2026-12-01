import type { ServiceConfig } from '../../configs';
import { markRead } from '../../threads/utils/markRead';
import {
	createMessagesService,
	type IMessagesService,
} from '../messagesService';
import type {
	IMessage,
	MessageModel,
	MessageSetReactionParams,
} from '../types/Message.types';

class Message implements IMessage {
	private readonly _serviceConfig: ServiceConfig;
	private readonly _messagesService: IMessagesService;
	id;
	threadId?: MessageModel['threadId'];
	seq?: MessageModel['seq'];

	constructor(
		rawMessage: MessageModel,
		{
			serviceConfig,
		}: {
			serviceConfig: ServiceConfig;
		},
	) {
		this._serviceConfig = serviceConfig;
		this._messagesService = createMessagesService(serviceConfig);

		const { id, ...rest } = rawMessage;
		Object.assign(this, rest);
		this.id = id;
	}

	get serviceConfig(): ServiceConfig {
		return this._serviceConfig;
	}

	get messagesService(): IMessagesService {
		return this._messagesService;
	}

	async markRead() {
		if (!this.threadId) {
			throw new Error('Message has no threadId to mark read in');
		}
		// the backend resolves `id` to its seq when `upToSeq` is absent
		return markRead(this.serviceConfig)(this.threadId, {
			id: this.id,
			upToSeq: this.seq,
		});
	}

	async edit(body: string) {
		return this.messagesService.editMessage(this.id, body);
	}

	async delete() {
		return this.messagesService.deleteMessages([
			this.id,
		]);
	}

	async setReaction(params: MessageSetReactionParams) {
		return this.messagesService.setReaction(this.id, params);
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
