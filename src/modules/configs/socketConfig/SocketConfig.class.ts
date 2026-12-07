import type { Config } from '../types/Config.types';
import { warnOnPlainTransport } from '../utils/warnOnPlainTransport';

export interface SocketConfigInputSchema extends Config {
	baseUrl: string;
}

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
