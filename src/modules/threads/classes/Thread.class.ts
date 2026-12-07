import type { ServiceConfig } from '../../configs';
import {
	createMessagesService,
	type IMessagesService,
	type MessageHistorySearchParams,
} from '../../messages';
import type {
	MessageReadTarget,
	MessageSendContactParams,
	MessageSendInteractiveParams,
	MessageSendInternalNoteParams,
	MessageSendLocationParams,
	MessageSendOptions,
	MessageSendParams,
	MessageSendRawResponse,
	MessageSendResponse,
	MessageSendTypingParams,
} from '../../messages/types/Message.types';
import { routeMessageSend } from '../../messages/utils/routeMessageSend';
import { createPeerSenders } from '../../messages/utils/sendToPeer';
import { createThreadMember } from '../modules/members/classes/ThreadMember.class';
import type {
	ThreadGivePreviewParams,
	ThreadGivePreviewResponse,
	ThreadRemoveFromPreviewParams,
	ThreadUpgradePreviewParams,
} from '../modules/members/types/ThreadMemberAccess.types';
import { addMember } from '../modules/members/utils/addMember';
import {
	givePreview,
	removeFromPreview,
} from '../modules/members/utils/memberAccess';
import { removeMember } from '../modules/members/utils/removeMember';
import { transfer } from '../modules/members/utils/transfer';
import { upgradePreviewToFullMember } from '../modules/members/utils/upgradePreviewToFullMember';
import {
	addTag,
	removeTag,
	snooze,
	type ThreadTagModel,
	unsnooze,
} from '../modules/tags';
import type {
	ThreadFlushVariablesParams,
	ThreadSetVariablesParams,
} from '../modules/variables/types/ThreadVariable.types';
import { flushVariables } from '../modules/variables/utils/flushVariables';
import { locateVariables } from '../modules/variables/utils/locateVariables';
import { setVariables } from '../modules/variables/utils/setVariables';
import type {
	IThread,
	ThreadAddMemberParams,
	ThreadMemberModel,
	ThreadModel,
	ThreadRemoveMemberParams,
	ThreadTransferParams,
} from '../types/Thread.types';
import type { ThreadSetCrmContactResponse } from '../types/ThreadManagement.types';
import {
	handBackToBot,
	setCrmContact,
	takeOverFromBot,
} from '../utils/threadManagement';
import {
	assignModelFields,
	defineHiddenField,
} from '../../shared/utils/entityFields';

class Thread implements IThread {
	private declare readonly _serviceConfig: ServiceConfig;
	private declare readonly _messagesService: IMessagesService;
	id;
	members;

	constructor(
		rawThread: ThreadModel,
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

		const { id, members, ...rest } = rawThread;
		assignModelFields(this, rest);
		this.id = id;
		this.members = (members ?? []).map((rawMember) =>
			createThreadMember(rawMember as ThreadMemberModel, {
				serviceConfig,
				threadId: id,
			}),
		);
	}

	async fetchMessageHistory(params?: MessageHistorySearchParams) {
		return this.messagesService.fetchMessageHistory(this.id, params);
	}

	async sendMessage(
		params: MessageSendParams,
		options: MessageSendOptions = {},
	): Promise<MessageSendResponse> {
		return routeMessageSend(
			this.messagesService,
			{
				threadId: this.id,
			},
			params,
			options,
		);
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

	async sendInternalNote(
		params: MessageSendInternalNoteParams,
		{ sendId }: MessageSendOptions = {},
	): Promise<MessageSendRawResponse> {
		return this.messagesService.sendInternalNote({
			...params,
			to: {
				threadId: this.id,
			},
			sendId,
		});
	}

	private get peerSenders() {
		return createPeerSenders(this.messagesService, {
			threadId: this.id,
		});
	}

	async snooze(): Promise<void> {
		return snooze(this.serviceConfig)(this.id);
	}

	async unsnooze(): Promise<void> {
		return unsnooze(this.serviceConfig)(this.id);
	}

	async addTag(tag: string): Promise<ThreadTagModel> {
		return addTag(this.serviceConfig)(this.id, tag);
	}

	async removeTag(tag: string): Promise<void> {
		return removeTag(this.serviceConfig)(this.id, tag);
	}

	async setCrmContact(
		crmContactId: string,
	): Promise<ThreadSetCrmContactResponse> {
		return setCrmContact(this.serviceConfig, this.id, crmContactId);
	}

	async takeOverFromBot(): Promise<void> {
		return takeOverFromBot(this.serviceConfig, this.id);
	}

	async handBackToBot(): Promise<void> {
		return handBackToBot(this.serviceConfig, this.id);
	}

	async givePreview(
		params: ThreadGivePreviewParams,
	): Promise<ThreadGivePreviewResponse> {
		return givePreview(this.serviceConfig)(this.id, params);
	}

	async removeFromPreview(
		params: ThreadRemoveFromPreviewParams,
	): Promise<void> {
		return removeFromPreview(this.serviceConfig)(this.id, params);
	}

	async upgradePreviewToFullMember(params: ThreadUpgradePreviewParams) {
		return upgradePreviewToFullMember(this.serviceConfig)(this.id, params);
	}

	async addMember(params: ThreadAddMemberParams) {
		return addMember(this.serviceConfig)(this.id, params);
	}

	async removeMember(params: ThreadRemoveMemberParams) {
		return removeMember(this.serviceConfig)(this.id, params);
	}

	async transfer(params: ThreadTransferParams) {
		return transfer(this.serviceConfig)(this.id, params);
	}

	async locateVariables() {
		return locateVariables(this.serviceConfig)(this.id);
	}

	async setVariables(params: ThreadSetVariablesParams) {
		return setVariables(this.serviceConfig)(this.id, params);
	}

	async flushVariables(params: ThreadFlushVariablesParams) {
		return flushVariables(this.serviceConfig)(this.id, params);
	}

	async sendTyping(params: MessageSendTypingParams = {}): Promise<void> {
		return this.messagesService.sendTyping(this.id, params);
	}

	async markRead(params: MessageReadTarget): Promise<void> {
		return this.messagesService.markRead(this.id, params);
	}

	get serviceConfig(): ServiceConfig {
		return this._serviceConfig;
	}

	get messagesService(): IMessagesService {
		return this._messagesService;
	}
}

export function createThread(
	rawThread: ThreadModel,
	{
		serviceConfig,
	}: {
		serviceConfig: ServiceConfig;
	},
): IThread {
	return new Thread(rawThread, {
		serviceConfig,
	});
}
