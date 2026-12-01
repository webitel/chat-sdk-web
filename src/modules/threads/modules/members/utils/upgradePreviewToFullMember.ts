import type { ServiceConfig } from '../../../../configs';
import { getThreadMemberAccessService } from '../api/ThreadMemberAccess.api';
import { createThreadMember } from '../classes/ThreadMember.class';
import type {
	IThreadMember,
	ThreadMemberModel,
} from '../types/ThreadMember.types';
import type { ThreadUpgradePreviewParams } from '../types/ThreadMemberAccess.types';

/** `POST /v1/threads/{threadId}/preview/upgrade`, the new member as `IThreadMember` */
const upgradePreviewToFullMember =
	(config: ServiceConfig) =>
	async (
		threadId: string,
		params: ThreadUpgradePreviewParams,
	): Promise<IThreadMember> => {
		const { member } = await getThreadMemberAccessService(
			config,
		).upgradePreviewToFullMember(threadId, params);
		if (!member?.id) {
			throw new Error('preview upgrade returned no member');
		}
		return createThreadMember(member as ThreadMemberModel, {
			serviceConfig: config,
			threadId,
		});
	};

export { upgradePreviewToFullMember };
