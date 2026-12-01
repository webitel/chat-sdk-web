import type { ContactModel } from '../../../contacts/types/Contact.types';

/**
 * The contact inside a socket peer.
 *
 * REST counterpart: `WebitelImApiGatewayV1Contact` (`ContactModel`), of which
 * the socket sends only these fields.
 * REST ↔ socket sync requested: https://webitel.atlassian.net/browse/WMSG-529
 */
export type SocketContactModel = Pick<
	ContactModel,
	'sub' | 'name' | 'username' | 'iss' | 'type' | 'isBot'
>;
