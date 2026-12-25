import type { Config } from '../types/Config.types';
import { warnOnPlainTransport } from '../utils/warnOnPlainTransport';

export interface SocketConfigInputSchema extends Config {
	/**
	 * `wss://your-host/chat/ws`, or a path from the host root, `/chat/ws`,
	 * taken on the page's host. An `http(s)` URL is opened as `ws(s)`.
	 */
	baseUrl: string;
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

	constructor({ baseUrl, accessToken }: SocketConfigInputSchema) {
		this.baseUrl = baseUrl;
		this.accessToken = accessToken;

		warnOnPlainTransport(this.baseUrl);
	}
}

export function createSocketConfig(
	rawSocketConfig: SocketConfigInputSchema,
): SocketConfig {
	return new SocketConfig(rawSocketConfig);
}
