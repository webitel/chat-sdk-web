import type { ServiceConfig } from '../../configs';
import { getThreadsService } from '../api/Threads.api';
import type { ThreadSendTypingParams } from '../types/Thread.types';

const sendTyping =
	(config: ServiceConfig) =>
	async (threadId: string, params?: ThreadSendTypingParams): Promise<void> =>
		getThreadsService(config).sendTyping(threadId, params);

export { sendTyping };
