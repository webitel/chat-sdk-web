import type {
	WebitelImApiGatewayV1ThreadQueue as LeftThreadQueue,
	ThreadManagementSearchLeftParams as LeftThreadSearchParams,
	WebitelImApiGatewayV1SearchLeftResponse as LeftThreadSearchRawResult,
} from '@webitel/api-services/gen/models';

import type {
	MessageHistorySearchParams,
	MessageHistorySearchResult,
} from '../../../../messages/types/Message.types';
import type {
	ThreadMemberModel,
	ThreadModel,
} from '../../../types/Thread.types';

type LeftThreadSearchResult = {
	items: ILeftThread[];
	next: boolean;
};

/**
 * A thread the caller has left. Its `members` are plain data: a former member
 * cannot act on them, nor send, transfer or set variables, only read.
 */
interface ILeftThread extends Omit<ThreadModel, 'members' | 'threadId'> {
	/** the thread, also when the backend lists the caller's membership periods */
	id: ThreadModel['id'];
	/** the caller's membership period this item is; set when the backend lists periods (`thread_id` + period `id`) */
	membershipId?: string;
	members: ThreadMemberModel[];
	/** the queue the caller received the thread through; unset when the backend does not know it */
	queue?: LeftThreadQueue;

	fetchMessageHistory: (
		params?: MessageHistorySearchParams,
	) => Promise<MessageHistorySearchResult>;
}

export type {
	ILeftThread,
	LeftThreadQueue,
	LeftThreadSearchParams,
	LeftThreadSearchRawResult,
	LeftThreadSearchResult,
};
