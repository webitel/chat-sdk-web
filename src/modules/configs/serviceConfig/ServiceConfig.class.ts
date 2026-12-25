import axios, { type AxiosInstance } from 'axios';
import * as qs from 'qs-esm';

import type { Config } from '../types/Config.types';
import { warnOnPlainTransport } from '../utils/warnOnPlainTransport';

const ACCESS_HEADER = 'X-Webitel-Access';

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

	axiosInstance: AxiosInstance;

	constructor({ baseUrl, accessToken, mediaUrl }: ServiceConfigInputSchema) {
		this.baseUrl = baseUrl;
		this.accessToken = accessToken;
		this.mediaUrl = mediaUrl && resolveMediaUrl(mediaUrl, baseUrl);

		this.axiosInstance = axios.create({
			baseURL: this.baseUrl,
			paramsSerializer: (params) =>
				qs.stringify(params, {
					allowDots: true,
					arrayFormat: 'repeat',
				}),
		});

		warnOnPlainTransport(this.baseUrl);
		this.setupAxiosTokenHandler();
		this.setupErrorHeaderCleanup();
	}

	/**
	 * A failed request rejects with an `AxiosError` whose `config.headers` hold
	 * the access token. Integrators log and report these errors, so the header
	 * is removed before the error leaves the SDK. Retrying with `error.config`
	 * still works: the token is added again from the instance defaults or the
	 * token getter.
	 */
	setupErrorHeaderCleanup() {
		this.axiosInstance.interceptors.response.use(undefined, (error) => {
			const headers = error?.config?.headers;
			if (headers) {
				if (typeof headers.delete === 'function') {
					headers.delete(ACCESS_HEADER);
				} else {
					delete headers[ACCESS_HEADER];
				}
			}
			return Promise.reject(error);
		});
	}

	setupAxiosTokenHandler() {
		if (typeof this.accessToken === 'function') {
			this.axiosInstance.interceptors.request.use(async (config) => {
				config.headers[ACCESS_HEADER] = await (
					this.accessToken as () => string
				)();
				return config;
			});
		} else {
			this.axiosInstance.defaults.headers.common[ACCESS_HEADER] =
				this.accessToken;
		}
	}
}

export function createServiceConfig(
	rawServiceConfig: ServiceConfigInputSchema,
): ServiceConfig {
	return new ServiceConfig(rawServiceConfig);
}
