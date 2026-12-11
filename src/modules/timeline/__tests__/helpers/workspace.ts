import type { SocketContactModel } from '../../../socket/types/models/SocketContactModel.types';
import type { SocketPeerModel } from '../../../socket/types/models/SocketPeerModel.types';
import type { ChatMessage } from '../../types/ChatMessage.types';

/** the members of a Webitel workspace chat: operators and bots speak for the contact centre */
const member = (id: string, contact: SocketContactModel): SocketPeerModel => ({
	id,
	contact,
	role: 'ROLE_MEMBER',
});

export const operator = member('m-operator', {
	name: 'Alina Timoshenko',
	type: 'webitel',
	sub: '101',
	iss: 'webitel',
});
export const colleague = member('m-colleague', {
	name: 'Oleh Bondar',
	type: 'webitel',
	sub: '102',
	iss: 'webitel',
});
export const bot = member('m-bot', {
	name: 'Helper',
	type: 'webchat',
	isBot: true,
});
export const client = member('m-client', {
	name: 'Emily Johnson',
	type: 'telegram',
});

/** a text message in `t-1`, from the client unless `sender` says otherwise */
export const workspaceMessage = (extra: Partial<ChatMessage> = {}) =>
	({
		id: `msg-${extra.seq ?? 'x'}`,
		threadId: 't-1',
		seq: 1,
		type: extra.system ? 'system' : 'text',
		body: 'hi',
		createdAt: 1000,
		sender: client,
		...extra,
	}) as ChatMessage;
