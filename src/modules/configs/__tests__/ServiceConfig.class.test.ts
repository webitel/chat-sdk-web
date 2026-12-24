import { describe, expect, it } from 'vitest';

import { createServiceConfig } from '../serviceConfig/ServiceConfig.class';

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

	it('sends clientId as X-Webitel-Client on every request', () => {
		const cfg = createServiceConfig({
			baseUrl: 'https://api.example',
			accessToken: () => 'customer-jwt',
			clientId: 'app-client',
		});

		expect(cfg.clientId).toBe('app-client');
		expect(cfg.axiosInstance.defaults.headers.common['X-Webitel-Client']).toBe(
			'app-client',
		);
	});

	it.each([
		undefined,
		'',
	])('sends no X-Webitel-Client for clientId %o', (clientId) => {
		const cfg = createServiceConfig({
			baseUrl: 'https://api.example',
			accessToken: 'static-token',
			...(clientId !== undefined && {
				clientId,
			}),
		});

		expect(
			cfg.axiosInstance.defaults.headers.common['X-Webitel-Client'],
		).toBeUndefined();
	});
});
