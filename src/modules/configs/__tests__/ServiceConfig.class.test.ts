import { AxiosError, type InternalAxiosRequestConfig } from 'axios';
import { describe, expect, it, vi } from 'vitest';

import {
	createServiceConfig,
	type ServiceConfig,
} from '../serviceConfig/ServiceConfig.class';

describe('createServiceConfig', () => {
	it('configures axios base URL and static access header', () => {
		const cfg = createServiceConfig({
			baseUrl: 'https://api.example',
			accessToken: 'static-token',
		});

		expect(cfg.baseUrl).toBe('https://api.example');
		expect(cfg.axiosInstance.defaults.baseURL).toBe('https://api.example');
		expect(cfg.axiosInstance.defaults.headers.common['X-Webitel-Access']).toBe(
			'static-token',
		);
	});

	it('uses an interceptor for a function accessToken instead of default header', () => {
		const cfg = createServiceConfig({
			baseUrl: 'https://api.example',
			accessToken: () => 'dynamic',
		});

		expect(
			cfg.axiosInstance.defaults.headers.common['X-Webitel-Access'],
		).toBeUndefined();
	});
});

describe('ServiceConfig: errors', () => {
	const failingAdapter =
		(seen: string[] = []) =>
		async (config: InternalAxiosRequestConfig) => {
			seen.push(String(config.headers.get('X-Webitel-Access')));
			throw new AxiosError('Request failed', 'ERR_BAD_RESPONSE', config);
		};

	const requestError = async (cfg: ServiceConfig) => {
		try {
			await cfg.axiosInstance.get('/v1/threads');
		} catch (error) {
			return error as AxiosError;
		}
		throw new Error('expected the request to fail');
	};

	it('drops the access header from a failed request, static token', async () => {
		const cfg = createServiceConfig({
			baseUrl: 'https://api.example',
			accessToken: 'static-token',
		});
		cfg.axiosInstance.defaults.adapter = failingAdapter();

		const error = await requestError(cfg);

		expect(error.config?.headers.get('X-Webitel-Access')).toBeUndefined();
		expect(JSON.stringify(error.toJSON())).not.toContain('static-token');
	});

	it('drops the access header from a failed request, token getter', async () => {
		const cfg = createServiceConfig({
			baseUrl: 'https://api.example',
			accessToken: async () => 'dynamic-token',
		});
		cfg.axiosInstance.defaults.adapter = failingAdapter();

		const error = await requestError(cfg);

		expect(JSON.stringify(error.toJSON())).not.toContain('dynamic-token');
	});

	it('still sends the token when the request is retried with error.config', async () => {
		const cfg = createServiceConfig({
			baseUrl: 'https://api.example',
			accessToken: 'static-token',
		});
		const seen: string[] = [];
		cfg.axiosInstance.defaults.adapter = failingAdapter(seen);

		const error = await requestError(cfg);
		await cfg.axiosInstance.request(error.config ?? {}).catch(() => {});

		expect(seen).toEqual([
			'static-token',
			'static-token',
		]);
	});
});

describe('ServiceConfig: transport warning', () => {
	it('warns for http:// on a remote host', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

		createServiceConfig({
			baseUrl: 'http://chat.example',
			accessToken: 't',
		});

		expect(warn).toHaveBeenCalledTimes(1);
		expect(warn.mock.calls[0][0]).toContain('http://chat.example');
	});

	it('does not warn for https, localhost or a relative baseUrl', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

		for (const baseUrl of [
			'https://chat.example',
			'http://localhost:8080',
			'http://127.0.0.1:8080',
			'/api',
		]) {
			createServiceConfig({
				baseUrl,
				accessToken: 't',
			});
		}

		expect(warn).not.toHaveBeenCalled();
	});
});
