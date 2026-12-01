import type { SocketPeerModel } from './SocketPeerModel.types';

/**
 * REST counterpart: `WebitelImApiGatewayV1Thread` (`ThreadModel`).
 * Differs: `createdAt` is a number (REST: int64 as a string), `members` are
 * `SocketPeerModel`s, `type` is a free string (REST: `ThreadKind` enum), and
 * `domainId` is REST's `settings.domainId`; REST has many more fields.
 * REST ↔ socket sync requested: https://webitel.atlassian.net/browse/WMSG-529
 *
 * @see https://github.com/webitel/im-delivery-service/blob/main/api/asyncapi/asyncapi.yaml `WSThread`
 */
export interface SocketThreadModel {
	id: string;
	domainId: number;
	/** Unix ms */
	createdAt: number;
	subject: string;
	type: string;
	members?: SocketPeerModel[];
}
