import { describe, expect, it, vi } from 'vitest';

import { createChatsSocketClient } from '../classes/ChatsSocketClient';
import { ChatsSocketConnectionStatus } from '../enums/ChatsSocketConnectionStatus.enum';
import { ChatsSocketMessage } from '../enums/ChatsSocketMessage.enum';
import {
	answer,
	clientConfigs,
	connectedClient,
	drop,
	latestSocket,
	setupSocketTestEnvironment,
} from './helpers/socketTestUtils';

setupSocketTestEnvironment();

const typingFrame = () => ({
	data: JSON.stringify({
		payload: {
			typing_event: {
				thread_id: 't-1',
				timeout_ms: 5000,
			},
		},
	}),
});

describe('createChatsSocketClient unsubscribing', () => {
	it('onMessage returns a function that stops that subscriber only', async () => {
		const client = await connectedClient();
		const removed = vi.fn();
		const kept = vi.fn();
		const unsubscribe = client.onMessage(ChatsSocketMessage.Typing, removed);
		client.onMessage(ChatsSocketMessage.Typing, kept);

		unsubscribe();
		unsubscribe();
		latestSocket().onmessage?.(typingFrame());

		expect(removed).not.toHaveBeenCalled();
		expect(kept).toHaveBeenCalledOnce();
	});

	it('onState returns a function that stops state updates', async () => {
		const client = createChatsSocketClient(clientConfigs());
		const connecting = vi.fn();
		const unsubscribe = client.onState(
			ChatsSocketConnectionStatus.Connecting,
			connecting,
		);

		unsubscribe();
		const done = client.connect();
		await answer(latestSocket());
		await done;

		expect(connecting).not.toHaveBeenCalled();
	});

	it('onReconnected returns a function that stops catch-up calls', async () => {
		const client = await connectedClient();
		const removed = vi.fn();
		const kept = vi.fn();
		const unsubscribe = client.onReconnected(removed);
		client.onReconnected(kept);

		unsubscribe();
		drop(latestSocket());
		await vi.advanceTimersByTimeAsync(1_000);
		await answer(latestSocket());

		expect(removed).not.toHaveBeenCalled();
		expect(kept).toHaveBeenCalledOnce();
	});
});
