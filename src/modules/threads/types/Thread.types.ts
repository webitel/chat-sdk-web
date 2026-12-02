import type {
	ThreadManagementSearchParams,
	WebitelImApiGatewayV1Thread as ThreadRawModel,
	WebitelImApiGatewayV1SearchThreadResponse as ThreadSearchRawResult,
} from '@webitel/api-services/gen/models';

import type { ServiceConfigurable } from '../../configs';
import type {
	IMessageSender,
	MessageHistorySearchParams,
	MessageHistorySearchResult,
	MessageReadTarget,
	MessageSendInternalNoteParams,
	MessageSendOptions,
	MessageSendRawResponse,
	MessageSendTypingParams,
} from '../../messages/types/Message.types';
import type {
	IThreadMember,
	ThreadAddMemberParams,
	ThreadAddMemberResponse,
	ThreadMemberModel,
	ThreadRemoveMemberParams,
	ThreadRemoveMemberResponse,
	ThreadTransferParams,
	ThreadTransferResponse,
} from '../modules/members/types/ThreadMember.types';
import type {
	ThreadGivePreviewParams,
	ThreadGivePreviewResponse,
	ThreadRemoveFromPreviewParams,
	ThreadUpgradePreviewParams,
} from '../modules/members/types/ThreadMemberAccess.types';
import type { ThreadTagModel } from '../modules/tags/types/ThreadTag.types';
import type {
	ThreadFlushVariablesParams,
	ThreadSearchVariablesParams,
	ThreadSearchVariablesResponse,
	ThreadSetVariablesParams,
	ThreadVariablesModel,
	ThreadVariablesResponse,
} from '../modules/variables/types/ThreadVariable.types';
import type { ThreadSetCrmContactResponse } from './ThreadManagement.types';

type ThreadModel = ThreadRawModel & {
	id: NonNullable<ThreadRawModel['id']>;
};

interface IThread
	extends Omit<ThreadModel, 'members'>,
		ServiceConfigurable,
		IMessageSender {
	id: ThreadModel['id'];
	members: IThreadMember[];

	fetchMessageHistory: (
		params?: MessageHistorySearchParams,
	) => Promise<MessageHistorySearchResult>;

	addMember: (
		params: ThreadAddMemberParams,
	) => Promise<ThreadAddMemberResponse>;

	removeMember: (
		params: ThreadRemoveMemberParams,
	) => Promise<ThreadRemoveMemberResponse>;

	transfer: (params: ThreadTransferParams) => Promise<ThreadTransferResponse>;

	locateVariables: () => Promise<ThreadVariablesResponse>;

	setVariables: (
		params: ThreadSetVariablesParams,
	) => Promise<ThreadVariablesResponse>;

	flushVariables: (
		params: ThreadFlushVariablesParams,
	) => Promise<ThreadVariablesResponse>;

	/**
	 * Shows "…is typing" to the other members for `timeoutMs` (server default
	 * about 6s, at most 30s). Call it again while the user keeps typing.
	 */
	sendTyping: (params?: MessageSendTypingParams) => Promise<void>;

	/** Reads the thread up to message `id`, or up to `upToSeq` (which wins). */
	markRead: (params: MessageReadTarget) => Promise<void>;

	/**
	 * A note for Webitel users only: never delivered to the client or to an
	 * external messenger.
	 */
	sendInternalNote: (
		params: MessageSendInternalNoteParams,
		options?: MessageSendOptions,
	) => Promise<MessageSendRawResponse>;

	/** Moves the thread to the caller's Snoozed tab; see `ThreadTag.Snoozed`. */
	snooze: () => Promise<void>;
	unsnooze: () => Promise<void>;
	/** Adds one of the caller's own tags; other members do not see it. */
	addTag: (tag: string) => Promise<ThreadTagModel>;
	/** Removes the caller's tag by name; succeeds when it is absent. */
	removeTag: (tag: string) => Promise<void>;

	/** The CRM contact the operator picked for this thread; `''` clears it. */
	setCrmContact: (crmContactId: string) => Promise<ThreadSetCrmContactResponse>;
	/** The operator takes the conversation over from the thread's bot. */
	takeOverFromBot: () => Promise<void>;
	/** Hands the conversation back to the bot; the operator stays a member. */
	handBackToBot: () => Promise<void>;

	/**
	 * Gives `contact` read access for `durationMs` without making it a member;
	 * extends a preview that is still active.
	 */
	givePreview: (
		params: ThreadGivePreviewParams,
	) => Promise<ThreadGivePreviewResponse>;
	removeFromPreview: (params: ThreadRemoveFromPreviewParams) => Promise<void>;
	/** Revokes the preview and adds the contact as a member, atomically. */
	upgradePreviewToFullMember: (
		params: ThreadUpgradePreviewParams,
	) => Promise<IThreadMember>;
}

type ThreadSearchParams = ThreadManagementSearchParams;

type ThreadSearchResult = Omit<ThreadSearchRawResult, 'items'> & {
	items: IThread[];
};

export type {
	IThread,
	IThreadMember,
	ThreadAddMemberParams,
	ThreadAddMemberResponse,
	ThreadFlushVariablesParams,
	ThreadMemberModel,
	ThreadModel,
	ThreadRemoveMemberParams,
	ThreadRemoveMemberResponse,
	ThreadSearchParams,
	ThreadSearchRawResult,
	ThreadSearchResult,
	ThreadSearchVariablesParams,
	ThreadSearchVariablesResponse,
	ThreadSetVariablesParams,
	ThreadTransferParams,
	ThreadTransferResponse,
	ThreadVariablesModel,
	ThreadVariablesResponse,
};
