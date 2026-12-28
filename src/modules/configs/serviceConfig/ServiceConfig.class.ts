import axios, { type AxiosInstance } from 'axios';
import * as qs from 'qs-esm';

import type { Config } from '../types/Config.types';
export interface ServiceConfigInputSchema extends Config {
	baseUrl: string;
	/**
	 * The IM gateway's media endpoint: `https://your-host/im/media`, or a path
	 * from the host root, `/im/media`, taken on `baseUrl`'s host (the endpoint
	 * is not under `/api`). When set, files are uploaded there, which also
	 * takes a guest's token. When not, to `{baseUrl}/storage/file/{key}/upload?channel=chat`,
	 * which takes a Webitel user's token only.
	 */
	mediaUrl?: string;
	/** The app's client id, sent as `X-Webitel-Client`. A customer's JWT is refused without it. */
	clientId?: string;
	/** The app's own headers for every request. A getter is read on each one. */
	headers?: Record<string, string> | (() => Record<string, string>);
}

/**
 * `mediaUrl` as a full URL. A relative one would otherwise be joined under
 * `baseUrl`'s path (`/api/im/media`) by axios.
 */
const resolveMediaUrl = (mediaUrl: string, baseUrl: string): string => {
	try {
		const page = globalThis.location?.href;
		return new URL(mediaUrl, page ? new URL(baseUrl, page) : baseUrl).href;
	} catch {
		throw new Error(
			`mediaUrl "${mediaUrl}" cannot be resolved against baseUrl "${baseUrl}": give a full URL`,
		);
	}
};

export class ServiceConfig implements ServiceConfigInputSchema {
	baseUrl;
	accessToken;
	mediaUrl;
	clientId;
	headers;

	axiosInstance: AxiosInstance;

	constructor({
		baseUrl,
		accessToken,
		mediaUrl,
		clientId,
		headers,
	}: ServiceConfigInputSchema) {
		this.baseUrl = baseUrl;
		this.accessToken = accessToken;
		this.mediaUrl = mediaUrl && resolveMediaUrl(mediaUrl, baseUrl);
		this.clientId = clientId;
		this.headers = headers;

		this.axiosInstance = axios.create({
			baseURL: this.baseUrl,
			headers: {
				...(clientId && {
					'X-Webitel-Client': clientId,
				}),
			},
			paramsSerializer: (params) =>
				qs.stringify(params, {
					allowDots: true,
					arrayFormat: 'repeat',
				}),
		});

		this.setupAxiosTokenHandler();
		this.setupAxiosHeaders();
	}

	setupAxiosHeaders() {
		const { headers } = this;
		if (!headers) return;
		this.axiosInstance.interceptors.request.use((config) => {
			config.headers.set(typeof headers === 'function' ? headers() : headers);
			return config;
		});
	}

	setupAxiosTokenHandler() {
		if (typeof this.accessToken === 'function') {
			this.axiosInstance.interceptors.request.use(async (config) => {
				config.headers['X-Webitel-Access'] = await (
					this.accessToken as () => string
				)();
				return config;
			});
		} else {
			this.axiosInstance.defaults.headers.common['X-Webitel-Access'] =
				this.accessToken;
		}
	}
}

export function createServiceConfig(
	rawServiceConfig: ServiceConfigInputSchema,
): ServiceConfig {
	return new ServiceConfig(rawServiceConfig);
}
