import { vi } from 'vitest';

import type {
	ChatsSocketAckTarget,
	IChatsSocketClient,
	IChatsSocketClientEventSubscriber,
} from '../../classes/ChatsSocketClient';
import type { ChatsSocketMessage } from '../../enums/ChatsSocketMessage.enum';
import type { ChatsSocketReconnectedPayload } from '../../types/ChatsSocketConnectionState.types';

/**
 * A socket client the test drives, for code that uses one (not for testing
 * the client itself: that is `MockWebSocket` in `socketTestUtils`). Only
 * subscribing is real; `emit` and `reconnect` play the server.
 */
export const createFakeSocketClient = () => {
	const handlers = new Map<string, Set<IChatsSocketClientEventSubscriber>>();
	const reconnected = new Set<
		(payload: ChatsSocketReconnectedPayload) => void
	>();
	const ack = vi.fn((_target: ChatsSocketAckTarget) => true);
	const client: Pick<
		IChatsSocketClient,
		'onMessage' | 'onReconnected' | 'ack'
	> = {
		onMessage: vi.fn((name, subscriber) => {
			const subscribers = handlers.get(name) ?? new Set();
			handlers.set(name, subscribers);
			subscribers.add(subscriber);
			return () => {
				subscribers.delete(subscriber);
			};
		}),
		onReconnected: vi.fn((subscriber) => {
			reconnected.add(subscriber);
			return () => {
				reconnected.delete(subscriber);
			};
		}),
		ack,
	};
	return {
		...client,
		/** an accepted socket by default; `mockReturnValue(false)` for one that is not */
		ack,
		/** the server sends `name` with `payload` (camelCase, as subscribers get it) */
		emit: (name: ChatsSocketMessage, payload: unknown) => {
			for (const subscriber of handlers.get(name) ?? []) subscriber(payload);
		},
		/** the socket came back after a drop */
		reconnect: (attempt = 1) => {
			for (const subscriber of reconnected)
				subscriber({
					attempt,
				});
		},
		/** subscribers still registered, to check that `dispose` removed them */
		listenerCount: () =>
			[
				...handlers.values(),
			].reduce((count, subscribers) => count + subscribers.size, 0) +
			reconnected.size,
	};
};
