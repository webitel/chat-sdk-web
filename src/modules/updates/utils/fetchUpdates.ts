import type { ServiceConfig } from '../../configs';
import { createMessage } from '../../messages/classes/Message.class';
import type { MessageModel } from '../../messages/types/Message.types';
import { createThread } from '../../threads/classes/Thread.class';
import type { ThreadModel } from '../../threads/types/Thread.types';
import { getUpdatesService } from '../api/Updates.api';
import type {
	UpdatesResult,
	UpdatesThreadChanges,
	UpdatesThreadRawChanges,
} from '../types/Updates.types';

const toThreadChanges = (
	{ dialog, messages, topMessage, ...rest }: UpdatesThreadRawChanges,
	serviceConfig: ServiceConfig,
): UpdatesThreadChanges => {
	// an updated message does not carry its thread; markRead needs it
	const toMessage = (raw: object) =>
		createMessage(
			{
				...raw,
				threadId: rest.threadId,
			} as MessageModel,
			{
				serviceConfig,
			},
		);
	return {
		...rest,
		dialog: dialog
			? createThread(dialog as ThreadModel, {
					serviceConfig,
				})
			: undefined,
		messages: (messages ?? []).map(toMessage),
		topMessage: topMessage ? toMessage(topMessage) : undefined,
	};
};

/** `POST /v1/updates`, with threads and messages as SDK entities */
const fetchUpdates = async (
	config: ServiceConfig,
	cursor?: string,
): Promise<UpdatesResult> => {
	const { threads, ...rest } =
		await getUpdatesService(config).getUpdates(cursor);
	return {
		...rest,
		threads: (threads ?? []).map((changes) => toThreadChanges(changes, config)),
	};
};

export { fetchUpdates };
