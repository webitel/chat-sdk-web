import { describe, expect, it, vi } from 'vitest';

import { createServiceConfig, createSocketConfig } from '../../configs';
import { createChatsSocketClient } from '../classes/ChatsSocketClient';
import {
	latestSocket,
	setupSocketTestEnvironment,
} from './helpers/socketTestUtils';

setupSocketTestEnvironment();

const openSocketAt = (baseUrl: string) => {
	const client = createChatsSocketClient({
		socketConfig: createSocketConfig({
			baseUrl,
			accessToken: 'token-123',
		}),
		serviceConfig: createServiceConfig({
			baseUrl: 'https://api.example.test',
			accessToken: 'svc-token',
		}),
	});
	// the attempt stays open: only the URL it was given matters here
	void client.connect().catch(() => {});
	return latestSocket()?.url;
};

describe('createChatsSocketClient socket URL', () => {
	it('opens a full ws(s) URL as given', () => {
		expect(openSocketAt('wss://test.webitel.me/im/ws')).toBe(
			'wss://test.webitel.me/im/ws',
		);
	});

	it("takes a path on the page's host, wss on an https page", () => {
		vi.stubGlobal('location', {
			href: 'https://test.webitel.me/agent-workspace/chats',
		});

		expect(openSocketAt('/im/ws')).toBe('wss://test.webitel.me/im/ws');
	});

	it('opens ws on an http page', () => {
		vi.stubGlobal('location', {
			href: 'http://localhost:8080/chats',
		});

		expect(openSocketAt('/im/ws')).toBe('ws://localhost:8080/im/ws');
	});

	it('opens an http(s) URL as ws(s)', () => {
		expect(openSocketAt('https://test.webitel.me/im/ws')).toBe(
			'wss://test.webitel.me/im/ws',
		);
	});

	it('rejects a path when there is no page to resolve it against', async () => {
		const client = createChatsSocketClient({
			socketConfig: createSocketConfig({
				baseUrl: '/im/ws',
				accessToken: 'token-123',
			}),
			serviceConfig: createServiceConfig({
				baseUrl: 'https://api.example.test',
				accessToken: 'svc-token',
			}),
		});

		await expect(client.connect()).rejects.toThrow(TypeError);
	});
});
