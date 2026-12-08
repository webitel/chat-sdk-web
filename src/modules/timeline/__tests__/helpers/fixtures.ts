import type { SocketMessageModel } from '../../../socket/types/models/SocketMessageModel.types';
import type { SocketPeerModel } from '../../../socket/types/models/SocketPeerModel.types';
import type { SocketThreadModel } from '../../../socket/types/models/SocketThreadModel.types';

/** a thread member as socket events carry it; its name is its id */
export const peer = (id = 'mem-1'): SocketPeerModel => ({
	id,
	contact: {
		sub: `sub-${id}`,
		name: id,
	},
	role: 'ROLE_MEMBER',
});

/** a thread as the socket's `ThreadCreated` sends it */
export const socketThread = (
	id: string,
	extra: Partial<SocketThreadModel> = {},
): SocketThreadModel => ({
	id,
	domainId: 1,
	createdAt: 5000,
	subject: `subject ${id}`,
	type: 'chat',
	members: [
		peer(),
	],
	...extra,
});

/** a text message in thread `t-1` as the socket sends it; `seq` also sets `createdAt` */
export const socketMessage = (
	id: string,
	seq: number,
	extra: Partial<SocketMessageModel> = {},
): SocketMessageModel => ({
	id,
	sendId: undefined,
	threadId: 't-1',
	sender: peer(),
	createdAt: seq * 1000,
	body: `body ${id}`,
	type: 'text',
	seq,
	...extra,
});
