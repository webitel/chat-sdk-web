import axios, { AxiosError } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createServiceConfig } from '../../configs';
import { createAccountService } from '../accountService';

afterEach(() => {
	vi.restoreAllMocks();
});

describe('accountService.issueToken', () => {
	it("posts the token request without the config's token getter", async () => {
		const accessToken = vi.fn(async () => 'should-not-be-used');
		const config = createServiceConfig({
			baseUrl: 'https://example.test/api',
			accessToken,
		});
		const instancePost = vi.spyOn(config.axiosInstance, 'post');
		const post = vi.spyOn(axios, 'post').mockResolvedValue({
			data: {
				token: {
					access_token: 'tok_1',
					expires_in: 3600,
					refresh_token: 'ref_1',
					token_type: 'Bearer',
				},
				contact: {
					given_name: 'Ann',
					metadata: {
						order_id: 'ord_1',
					},
				},
			},
		});

		const result = await createAccountService(config).issueToken(
			{
				clientId: 'app_client',
				identity: {
					sub: 'visitor_1',
					iss: 'https://portal.example.test',
					givenName: 'Ann',
					metadata: {
						order_id: 'ord_1',
					},
				},
			},
			{
				headers: {
					'X-Webitel-Device': 'dev_1',
				},
			},
		);

		expect(post).toHaveBeenCalledWith(
			'/v1/auth/token',
			{
				client_id: 'app_client',
				identity: {
					sub: 'visitor_1',
					iss: 'https://portal.example.test',
					given_name: 'Ann',
					metadata: {
						order_id: 'ord_1',
					},
				},
			},
			{
				baseURL: 'https://example.test/api',
				headers: {
					'X-Webitel-Device': 'dev_1',
				},
			},
		);
		expect(instancePost).not.toHaveBeenCalled();
		expect(accessToken).not.toHaveBeenCalled();
		expect(result).toEqual({
			token: {
				accessToken: 'tok_1',
				expiresIn: 3600,
				refreshToken: 'ref_1',
				tokenType: 'Bearer',
			},
			contact: {
				givenName: 'Ann',
				metadata: {
					order_id: 'ord_1',
				},
			},
		});
	});

	it('refreshes with a refresh token', async () => {
		const config = createServiceConfig({
			baseUrl: 'https://example.test/api',
			accessToken: 'old',
		});
		const post = vi.spyOn(axios, 'post').mockResolvedValue({
			data: {},
		});

		await createAccountService(config).issueToken({
			refreshToken: 'ref_1',
		});

		expect(post).toHaveBeenCalledWith(
			'/v1/auth/token',
			{
				refresh_token: 'ref_1',
			},
			{
				baseURL: 'https://example.test/api',
				headers: undefined,
			},
		);
	});

	it('leaves the request body out of a failed call error', async () => {
		const adapter = axios.defaults.adapter;
		axios.defaults.adapter = async (requestConfig) => {
			throw new AxiosError('failed', 'ERR_BAD_REQUEST', requestConfig);
		};

		const error = await createAccountService(
			createServiceConfig({
				baseUrl: 'https://example.test/api',
				accessToken: 'old',
			}),
		)
			.issueToken({
				refreshToken: 'ref_2',
			})
			.catch((err) => err);
		axios.defaults.adapter = adapter;

		expect(error.message).toBe('failed');
		expect(JSON.stringify(error)).not.toContain('ref_2');
	});
});
