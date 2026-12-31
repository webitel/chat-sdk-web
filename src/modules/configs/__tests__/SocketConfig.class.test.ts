import { describe, expect, it, vi } from 'vitest';

import { createSocketConfig } from '../socketConfig/SocketConfig.class';

describe('createSocketConfig', () => {
	it('stores baseUrl and accessToken on the instance', () => {
		const cfg = createSocketConfig({
			baseUrl: 'wss://ws.example/stream',
			accessToken: 'ws-secret',
		});

		expect(cfg.baseUrl).toBe('wss://ws.example/stream');
		expect(cfg.accessToken).toBe('ws-secret');
	});

	it('keeps an accessToken getter as-is, to be called on every connect', () => {
		const getter = () => 'fresh-token';
		const cfg = createSocketConfig({
			baseUrl: 'wss://ws.example/stream',
			accessToken: getter,
		});

		expect(cfg.accessToken).toBe(getter);
	});
});

describe('createSocketConfig: transport warning', () => {
	it('warns for ws:// on a remote host, not for wss:// or a local one', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

		createSocketConfig({
			baseUrl: 'wss://ws.example/stream',
			accessToken: 't',
		});
		createSocketConfig({
			baseUrl: 'ws://127.0.0.1:9000/stream',
			accessToken: 't',
		});
		expect(warn).not.toHaveBeenCalled();

		createSocketConfig({
			baseUrl: 'ws://ws.example/stream',
			accessToken: 't',
		});
		expect(warn).toHaveBeenCalledTimes(1);
		expect(warn.mock.calls[0][0]).toContain('ws://ws.example');
	});
});
