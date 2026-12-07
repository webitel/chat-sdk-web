import type { SocketPeerModel } from '../../socket/types/models/SocketPeerModel.types';
import type { ThreadTimelineSelf } from '../createThreadTimeline';

/** a thread member as far as finding the caller needs */
interface SelfCandidate {
	readonly id?: string;
	readonly contact?: {
		readonly id?: string;
		readonly sub?: string;
		readonly iss?: string;
	};
}

const isSelfContact = (
	contact: SelfCandidate['contact'],
	self: ThreadTimelineSelf,
) =>
	(self.id !== undefined && contact?.id === self.id) ||
	(self.sub !== undefined &&
		contact?.sub === self.sub &&
		contact?.iss === self.iss);

/** the member whose contact is `self`: by contact id, or by `sub` + `iss` */
export const findSelfMemberId = (
	members: readonly SelfCandidate[] | undefined,
	self: ThreadTimelineSelf,
): string | undefined =>
	(members ?? []).find(({ contact }) => isSelfContact(contact, self))?.id;

/**
 * Whether a socket peer is the caller: one of `selfMemberIds`, or a contact
 * with `self`'s `sub` + `iss` (socket contacts carry no contact id).
 */
export const isSelfPeer = (
	peer: SocketPeerModel | undefined,
	self: ThreadTimelineSelf,
	selfMemberIds: ReadonlySet<string> = new Set(),
): boolean =>
	!!peer && (selfMemberIds.has(peer.id) || isSelfContact(peer.contact, self));
