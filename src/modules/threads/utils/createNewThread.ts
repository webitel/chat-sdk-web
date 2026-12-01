import type { ServiceConfig } from '../../configs';
import { getThreadManagementService } from '../api/ThreadManagement.api';
import { createThread } from '../classes/Thread.class';
import type { IThread, ThreadModel } from '../types/Thread.types';
import type { ThreadCreateParams } from '../types/ThreadManagement.types';

/** `POST /v1/threads`, the created thread as an `IThread` */
const createNewThread = async (
	config: ServiceConfig,
	params: ThreadCreateParams,
): Promise<IThread> => {
	const { thread } =
		await getThreadManagementService(config).createThread(params);
	if (!thread?.id) {
		throw new Error('POST /v1/threads returned no thread');
	}
	return createThread(thread as ThreadModel, {
		serviceConfig: config,
	});
};

export { createNewThread };
