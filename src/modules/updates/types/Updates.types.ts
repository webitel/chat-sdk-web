import type {
	WebitelImApiGatewayV1GetUpdatesResponse as UpdatesRawResponse,
	WebitelImApiGatewayV1ThreadUpdates as UpdatesThreadRawChanges,
} from '@webitel/api-services/gen/models';

import type { IMessage } from '../../messages/types/Message.types';
import type { IThread } from '../../threads/types/Thread.types';

/**
 * What changed in one thread since the cursor. `dialog` is the thread itself
 * when it changed; `messages` and `topMessage` are SDK messages carrying the
 * thread's `threadId`.
 */
type UpdatesThreadChanges = Omit<
	UpdatesThreadRawChanges,
	'dialog' | 'messages' | 'topMessage'
> & {
	dialog?: IThread;
	messages: IMessage[];
	topMessage?: IMessage;
};

/**
 * `POST /v1/updates`. Keep `cursor` for the next call. With `resync`, the
 * cursor was empty, unusable or too far behind (over 1000 changes): reload
 * the thread list, then continue from `cursor`.
 */
type UpdatesResult = Omit<UpdatesRawResponse, 'threads'> & {
	threads: UpdatesThreadChanges[];
};

export type {
	UpdatesRawResponse,
	UpdatesResult,
	UpdatesThreadChanges,
	UpdatesThreadRawChanges,
};
