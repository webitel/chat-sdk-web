import type { Config } from '../types/Config.types';
export interface SocketConfigInputSchema extends Config {
	baseUrl: string;
	/**
	 * The app's client id, sent with the token as `x-webitel-client`. A token
	 * from the app's own identity provider (a customer's JWT) needs it; a
	 * guest's token takes it too.
	 */
	clientId?: string;
}

export class SocketConfig implements SocketConfigInputSchema {
	accessToken;
	baseUrl;
	clientId?: string;

	constructor({ baseUrl, accessToken, clientId }: SocketConfigInputSchema) {
		this.baseUrl = baseUrl;
		this.accessToken = accessToken;
		this.clientId = clientId;
	}
}

export function createSocketConfig(
	rawSocketConfig: SocketConfigInputSchema,
): SocketConfig {
	return new SocketConfig(rawSocketConfig);
}
