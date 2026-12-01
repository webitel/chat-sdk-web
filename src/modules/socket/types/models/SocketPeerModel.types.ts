import type { SocketContactModel } from './SocketContactModel.types';

/**
 * As the server sends it (`ROLE_*`); the AsyncAPI example `member` is not what
 * arrives.
 *
 * REST counterpart: `WebitelImApiGatewayV1ThreadRole` (`ThreadMemberRole`), same values.
 */
export type SocketPeerRole =
	| 'ROLE_UNSPECIFIED'
	| 'ROLE_MEMBER'
	| 'ROLE_ADMIN'
	| 'ROLE_SUPERVISOR'
	| 'ROLE_OWNER';

/**
 * A thread participant: a message `sender`, `editedBy`, `deletedBy`, a status
 * `member`, a typing `from`, a button's `reactedBy` / `receiver`, a thread's
 * `members`.
 *
 * REST counterpart: `WebitelImApiGatewayV1ThreadMember` (`ThreadMemberModel`).
 * Differs: `contact` is the reduced `SocketContactModel`; no `permissions`.
 * REST ↔ socket sync requested: https://webitel.atlassian.net/browse/WMSG-529
 *
 * @see https://github.com/webitel/im-delivery-service/blob/main/api/asyncapi/asyncapi.yaml `WSPeer`
 */
export interface SocketPeerModel {
	/** member id */
	id: string;
	contact: SocketContactModel;
	role: SocketPeerRole;
}
