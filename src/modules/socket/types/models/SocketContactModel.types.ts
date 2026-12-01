import type { ContactModel } from '../../../contacts/types/Contact.types';

/**
 * The contact inside a socket peer.
 *
 * REST counterpart: `WebitelImApiGatewayV1Contact` (`ContactModel`), of which
 * the socket sends only these fields.
 */
export type SocketContactModel = Pick<
	ContactModel,
	'sub' | 'name' | 'username' | 'iss' | 'type' | 'isBot'
>;
