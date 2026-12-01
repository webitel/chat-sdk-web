import type { ServiceConfig } from '../../configs';
import { getThreadsService } from '../api/Threads.api';
import type { ThreadMarkReadParams } from '../types/Thread.types';

const markRead =
	(config: ServiceConfig) =>
	async (threadId: string, params: ThreadMarkReadParams): Promise<void> =>
		getThreadsService(config).markRead(threadId, params);

export { markRead };
