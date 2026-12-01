import type { SocketPeerModel } from './SocketPeerModel.types';

/**
 * REST counterpart: `WebitelImApiGatewayV1Thread` (`ThreadModel`).
 * Differs: `createdAt` is a number (REST: int64 as a string), `members` are
 * `SocketPeerModel`s, `domainId` is socket-only; REST has many more fields.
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
