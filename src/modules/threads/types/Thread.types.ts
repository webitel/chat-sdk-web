import type {
	ThreadManagementSearchParams,
	WebitelImApiGatewayV1Thread as ThreadRawModel,
	WebitelImApiGatewayV1SearchThreadResponse as ThreadSearchRawResult,
	WebitelImApiGatewayV1MessageSendTypingBody as ThreadSendTypingParams,
	WebitelImApiGatewayV1MessageReadBody,
} from '@webitel/api-services/gen/models';

import type { ServiceConfigurable } from '../../configs';
import type {
	IMessageSender,
	MessageHistorySearchParams,
	MessageHistorySearchResult,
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

/**
 * Read up to `upToSeq` (inclusive) or up to the message `id`. The generated
 * body has both optional; an empty one would reach the backend.
 */
type ThreadMarkReadParams =
	| (WebitelImApiGatewayV1MessageReadBody & {
			upToSeq: string;
	  })
	| (WebitelImApiGatewayV1MessageReadBody & {
			id: string;
	  });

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

	markRead: (params: ThreadMarkReadParams) => Promise<void>;

	sendTyping: (params?: ThreadSendTypingParams) => Promise<void>;
}

/**
 * `tags` / `excludeTags` are on the gateway since WS-56 but not in the
 * `@webitel/api-services` line this SDK builds against; drop them once it moves
 * to one that has them.
 */
type ThreadSearchParams = ThreadManagementSearchParams & {
	/** only threads the caller has tagged so (tags are the caller's own) */
	tags?: string[];
	/** leave out threads carrying any of these tags */
	excludeTags?: string[];
};

type ThreadSearchResult = Omit<ThreadSearchRawResult, 'items'> & {
	items: IThread[];
};

export type {
	IThread,
	IThreadMember,
	ThreadAddMemberParams,
	ThreadAddMemberResponse,
	ThreadFlushVariablesParams,
	ThreadMarkReadParams,
	ThreadMemberModel,
	ThreadModel,
	ThreadRemoveMemberParams,
	ThreadRemoveMemberResponse,
	ThreadSearchParams,
	ThreadSearchRawResult,
	ThreadSearchResult,
	ThreadSearchVariablesParams,
	ThreadSearchVariablesResponse,
	ThreadSendTypingParams,
	ThreadSetVariablesParams,
	ThreadTransferParams,
	ThreadTransferResponse,
	ThreadVariablesModel,
	ThreadVariablesResponse,
};
