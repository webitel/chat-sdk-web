import { describe, expect, it, vi } from 'vitest';

import { createChatsSocketClient } from '../classes/ChatsSocketClient';
import { ChatsSocketConnectionStatus } from '../enums/ChatsSocketConnectionStatus.enum';
import {
	answer,
	clientConfigs,
	connectedClient,
	drop,
	flushPromises,
	latestSocket,
	setupSocketTestEnvironment,
} from './helpers/socketTestUtils';

setupSocketTestEnvironment();

describe('createChatsSocketClient', () => {
	describe('getConnection / onConnectionChange', () => {
		it('starts idle, then connecting, signing in (connected, not authenticated), authenticated', async () => {
			const client = createChatsSocketClient(clientConfigs());
			expect(client.getConnection()).toEqual({
				status: ChatsSocketConnectionStatus.Idle,
				authenticated: false,
				reconnecting: false,
				attempt: 0,
			});
			const changes: unknown[] = [];
			client.onConnectionChange((connection) => changes.push(connection));

			const connecting = client.connect();
			await answer(latestSocket());
			await connecting;

			expect(changes).toEqual([
				{
					status: ChatsSocketConnectionStatus.Connecting,
					authenticated: false,
					reconnecting: false,
					attempt: 0,
				},
				{
					status: ChatsSocketConnectionStatus.Connected,
					authenticated: false,
					reconnecting: false,
					attempt: 0,
				},
				{
					status: ChatsSocketConnectionStatus.Connected,
					authenticated: true,
					reconnecting: false,
					attempt: 0,
				},
			]);
			expect(client.getConnection()).toBe(changes.at(-1));
		});

		it('reports a drop as reconnecting, with the time of the next retry, until answered', async () => {
			const client = await connectedClient();
			const now = Date.now();

			drop(latestSocket());
			await flushPromises();
			expect(client.getConnection()).toEqual({
				status: ChatsSocketConnectionStatus.Disconnected,
				authenticated: false,
				reconnecting: true,
				attempt: 0,
				nextRetryAt: now + 1_000,
			});

			await vi.advanceTimersByTimeAsync(1_000);
			expect(client.getConnection()).toEqual({
				status: ChatsSocketConnectionStatus.Connecting,
				authenticated: false,
				reconnecting: true,
				attempt: 1,
			});

			drop(latestSocket());
			await flushPromises();
			expect(client.getConnection()).toMatchObject({
				reconnecting: true,
				attempt: 1,
				nextRetryAt: now + 1_000 + 2_000,
			});

			await vi.advanceTimersByTimeAsync(2_000);
			await answer(latestSocket());
			expect(client.getConnection()).toEqual({
				status: ChatsSocketConnectionStatus.Connected,
				authenticated: true,
				reconnecting: false,
				attempt: 0,
			});
		});

		it('is not reconnecting after disconnect(), nor when reconnect is false', async () => {
			const client = await connectedClient();
			await client.disconnect();
			expect(client.getConnection()).toEqual({
				status: ChatsSocketConnectionStatus.Disconnected,
				authenticated: false,
				reconnecting: false,
				attempt: 0,
			});

			const once = await connectedClient({
				reconnect: false,
			});
			drop(latestSocket());
			await flushPromises();
			expect(once.getConnection()).toMatchObject({
				status: ChatsSocketConnectionStatus.Disconnected,
				reconnecting: false,
			});
			expect(once.getConnection().nextRetryAt).toBeUndefined();
		});

		it('keeps telling the other subscribers when one throws, and stops after unsubscribe', async () => {
			const client = createChatsSocketClient(clientConfigs());
			const later = vi.fn();
			client.onConnectionChange(() => {
				throw new Error('subscriber bug');
			});
			const unsubscribe = client.onConnectionChange(later);

			void client.connect();
			expect(later).toHaveBeenCalledOnce();

			unsubscribe();
			await answer(latestSocket());
			expect(later).toHaveBeenCalledOnce();
		});
	});
});
