import type { SocketMessageModel } from '../../../socket/types/models/SocketMessageModel.types';
import type { SocketPeerModel } from '../../../socket/types/models/SocketPeerModel.types';

/** a thread member as socket events carry it; its name is its id */
export const peer = (id = 'mem-1'): SocketPeerModel => ({
	id,
	contact: {
		sub: `sub-${id}`,
		name: id,
	},
	role: 'ROLE_MEMBER',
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
