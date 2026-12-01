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
	ThreadFlushVariablesParams,
	ThreadSearchVariablesParams,
	ThreadSearchVariablesResponse,
	ThreadSetVariablesParams,
	ThreadVariablesModel,
	ThreadVariablesResponse,
} from '../modules/variables/types/ThreadVariable.types';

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
