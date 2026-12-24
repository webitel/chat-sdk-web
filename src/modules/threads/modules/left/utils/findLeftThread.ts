import type { ServiceConfig } from '../../../../configs';
import type { ILeftThread } from '../types/LeftThread.types';
import { searchLeft } from './searchLeft';

/**
 * The backend has no "get one left thread" call, so asks `/v1/threads/left`
 * for `threadId` alone (`ids` takes the real thread id) and returns its
 * newest-listed membership period; `null` when the caller never left it.
 */
const findLeftThread =
	(config: ServiceConfig) =>
	async (threadId: string): Promise<ILeftThread | null> => {
		const { items } = await searchLeft(config)({
			ids: [
				threadId,
			],
			size: 1,
		});
		return items.find((thread) => thread.id === threadId) ?? null;
	};

export { findLeftThread };
