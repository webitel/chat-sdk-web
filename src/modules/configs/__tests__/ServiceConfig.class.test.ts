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

	const sentHeaders = async (cfg: ReturnType<typeof createServiceConfig>) => {
		const { config } = await cfg.axiosInstance.post('/v1/any', null, {
			adapter: async (request) => ({
				data: null,
				status: 200,
				statusText: 'OK',
				headers: {},
				config: request,
			}),
		});
		return config.headers;
	};

	it('sends clientId as X-Webitel-Client', async () => {
		const cfg = createServiceConfig({
			baseUrl: 'https://api.example',
			accessToken: () => 'customer-jwt',
			clientId: 'app-client',
		});

		const headers = await sentHeaders(cfg);

		expect(cfg.clientId).toBe('app-client');
		expect(headers.get('X-Webitel-Client')).toBe('app-client');
		expect(headers.get('X-Webitel-Access')).toBe('customer-jwt');
	});

	it.each([
		undefined,
		'',
	])('sends no X-Webitel-Client for clientId %o', async (clientId) => {
		const cfg = createServiceConfig({
			baseUrl: 'https://api.example',
			accessToken: 'static-token',
			clientId,
		});

		expect((await sentHeaders(cfg)).has('X-Webitel-Client')).toBe(false);
	});

	it("sends the app's headers, reading a getter on each request", async () => {
		const fixed = createServiceConfig({
			baseUrl: 'https://api.example',
			accessToken: 'static-token',
			headers: {
				'X-App': 'widget',
			},
		});
		let device = 'device-1';
		const dynamic = createServiceConfig({
			baseUrl: 'https://api.example',
			accessToken: 'static-token',
			headers: () => ({
				'X-Webitel-Device': device,
			}),
		});

		expect((await sentHeaders(fixed)).get('X-App')).toBe('widget');
		expect((await sentHeaders(dynamic)).get('X-Webitel-Device')).toBe(
			'device-1',
		);
		device = 'device-2';
		expect((await sentHeaders(dynamic)).get('X-Webitel-Device')).toBe(
			'device-2',
		);
	});
});
