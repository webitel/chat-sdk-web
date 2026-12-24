import type { Config } from '../types/Config.types';
export interface SocketConfigInputSchema extends Config {
	/**
	 * `wss://your-host/chat/ws`, or a path from the host root, `/chat/ws`,
	 * taken on the page's host. An `http(s)` URL is opened as `ws(s)`.
	 */
	baseUrl: string;
	/**
	 * The app's client id, sent with the token as `x-webitel-client`. A token
	 * from the app's own identity provider (a customer's JWT) needs it; a
	 * guest's token takes it too.
	 */
	clientId?: string;
}

/**
 * `baseUrl` as the URL a socket opens: a path is resolved against the page
 * (`new URL` alone rejects it), and `http(s)` becomes `ws(s)`.
 */
export const resolveSocketUrl = (baseUrl: string): string => {
	const page = globalThis.location?.href;
	const url = page ? new URL(baseUrl, page) : new URL(baseUrl);
	url.protocol = url.protocol.replace(/^http/, 'ws');
	return url.href;
};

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
