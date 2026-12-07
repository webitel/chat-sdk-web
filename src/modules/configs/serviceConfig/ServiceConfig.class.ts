import axios, { type AxiosInstance } from 'axios';
import * as qs from 'qs-esm';

import type { Config } from '../types/Config.types';
import { warnOnPlainTransport } from '../utils/warnOnPlainTransport';

const ACCESS_HEADER = 'X-Webitel-Access';

export interface ServiceConfigInputSchema extends Config {
	baseUrl: string;
}

export class ServiceConfig implements ServiceConfigInputSchema {
	baseUrl;
	accessToken;

	axiosInstance: AxiosInstance;

	constructor({ baseUrl, accessToken }: ServiceConfigInputSchema) {
		this.baseUrl = baseUrl;
		this.accessToken = accessToken;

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
