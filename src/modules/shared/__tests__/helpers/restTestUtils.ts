import { vi } from 'vitest';

import { createServiceConfig, type ServiceConfig } from '../../../configs';

/** A service config for tests; spy on its `axiosInstance` with `mockAxios`. */
export const testServiceConfig = () =>
	createServiceConfig({
		baseUrl: 'https://example.test',
		accessToken: 'token',
	});

type AxiosVerb = 'get' | 'post' | 'put' | 'patch' | 'delete';

/**
 * The config's axios `verb` answers `{ data }` (the wire body, snake_case).
 * Returns the spy, to assert the URL and the body sent.
 */
export const mockAxios = (
	config: ServiceConfig,
	verb: AxiosVerb,
	data: unknown = {},
) =>
	vi.spyOn(config.axiosInstance, verb).mockResolvedValue({
		data,
	});
