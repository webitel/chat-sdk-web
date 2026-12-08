import { describe, expect, it, vi } from 'vitest';

import { createChatsSocketClient } from '../classes/ChatsSocketClient';
import { ChatsSocketConnectionStatus } from '../enums/ChatsSocketConnectionStatus.enum';
import { ChatsSocketMessage } from '../enums/ChatsSocketMessage.enum';
import {
	answer,
	clientConfigs,
	connectedClient,
	connectedEventWireJson,
	flushPromises,
	latestSocket,
	MockWebSocket,
	setupSocketTestEnvironment,
} from './helpers/socketTestUtils';

setupSocketTestEnvironment();

describe('createChatsSocketClient', () => {
	it('moves to Connected when the socket opens and sends the access payload after the delay', async () => {
		const client = createChatsSocketClient(clientConfigs());
		const finished = client.connect();

		const ws = MockWebSocket.instances[0];
		expect(ws).toBeDefined();
		expect(client.connectionState).toBe(ChatsSocketConnectionStatus.Connecting);

		ws.onopen?.();
		expect(client.connectionState).toBe(ChatsSocketConnectionStatus.Connected);
		await flushPromises();
		expect(ws.send).toHaveBeenCalledWith(
			JSON.stringify({
				'x-webitel-access': 'token-123',
			}),
		);

		ws.onmessage?.({
			data: connectedEventWireJson(),
		});
		await finished;
	});

	it('sets Error when the socket errors', async () => {
		const client = createChatsSocketClient(clientConfigs());
		const finished = client.connect();
		const ws = MockWebSocket.instances[0];
		ws.onerror?.();
		await expect(finished).rejects.toThrow('failed to connect to socket');
		expect(client.connectionState).toBe(ChatsSocketConnectionStatus.Error);
	});

	it('disconnect closes the socket and clears state', async () => {
		const client = createChatsSocketClient(clientConfigs());
		const finished = client.connect();
		const ws = MockWebSocket.instances[0];
		ws.onopen?.();
		ws.onmessage?.({
			data: connectedEventWireJson(),
		});
		await finished;
		await client.disconnect();
		expect(ws.close).toHaveBeenCalled();
		expect(client.connectionState).toBe(
			ChatsSocketConnectionStatus.Disconnected,
		);
	});

	it('notifies onState subscribers when connection state changes', () => {
		const transitions: Array<{
			state: ChatsSocketConnectionStatus;
			previous: ChatsSocketConnectionStatus;
		}> = [];
		const client = createChatsSocketClient(clientConfigs());
		client.onState(ChatsSocketConnectionStatus.Connecting, ({ previous }) => {
			transitions.push({
				state: ChatsSocketConnectionStatus.Connecting,
				previous,
			});
		});
		client.onState(ChatsSocketConnectionStatus.Connected, ({ previous }) => {
			transitions.push({
				state: ChatsSocketConnectionStatus.Connected,
				previous,
			});
		});

		void client.connect();
		expect(transitions[0]).toEqual({
			state: ChatsSocketConnectionStatus.Connecting,
			previous: ChatsSocketConnectionStatus.Idle,
		});

		const ws = MockWebSocket.instances[0];
		ws.onopen?.();
		expect(transitions[1]).toEqual({
			state: ChatsSocketConnectionStatus.Connected,
			previous: ChatsSocketConnectionStatus.Connecting,
		});
	});

	describe('socket ownership', () => {
		it('closes the previous socket when connect() is called again', async () => {
			const client = await connectedClient();
			const oldSocket = latestSocket();

			void client.connect();

			expect(oldSocket.close).toHaveBeenCalled();
			expect(MockWebSocket.instances).toHaveLength(2);
		});

		it('ignores events from a socket it no longer uses', async () => {
			const client = await connectedClient();
			const oldSocket = latestSocket();
			const connectedMessage = vi.fn();
			const disconnectedState = vi.fn();
			client.onMessage(ChatsSocketMessage.Connected, connectedMessage);
			client.onState(
				ChatsSocketConnectionStatus.Disconnected,
				disconnectedState,
			);

			void client.connect();
			oldSocket.onopen?.();
			oldSocket.onerror?.();
			oldSocket.onmessage?.({
				data: connectedEventWireJson(),
			});
			oldSocket.onclose?.();
			await flushPromises();

			// once, by the handshake before it was replaced
			expect(oldSocket.send).toHaveBeenCalledOnce();
			expect(connectedMessage).not.toHaveBeenCalled();
			expect(disconnectedState).not.toHaveBeenCalled();
			expect(client.connectionState).toBe(
				ChatsSocketConnectionStatus.Connecting,
			);
		});

		it('rejects a pending connect() superseded by another one', async () => {
			const client = createChatsSocketClient(clientConfigs());
			const first = client.connect();
			const firstOutcome = expect(first).rejects.toThrow(
				'socket connect superseded',
			);

			const second = client.connect();
			await firstOutcome;
			await answer(latestSocket());
			await second;
		});

		it('rejects a pending connect() when disconnect() is called', async () => {
			const client = createChatsSocketClient(clientConfigs());
			const connecting = client.connect();
			const outcome = expect(connecting).rejects.toThrow('socket disconnected');

			await client.disconnect();

			await outcome;
			expect(client.connectionState).toBe(
				ChatsSocketConnectionStatus.Disconnected,
			);
		});
	});
	describe('state subscribers calling back into the client', () => {
		it('settles each connect() by its own socket when an Error subscriber connects again', async () => {
			const client = createChatsSocketClient(clientConfigs());
			let reconnecting: Promise<void> | null = null;
			client.onState(ChatsSocketConnectionStatus.Error, () => {
				reconnecting ??= client.connect();
			});
			const first = client.connect();
			const firstOutcome = expect(first).rejects.toThrow(
				'failed to connect to socket',
			);

			latestSocket().onerror?.();
			await firstOutcome;
			await answer(latestSocket());

			await expect(reconnecting).resolves.toBeUndefined();
			expect(client.connectionState).toBe(
				ChatsSocketConnectionStatus.Connected,
			);
		});

		it('closes the new socket when a Connecting subscriber disconnects', async () => {
			const client = createChatsSocketClient(clientConfigs());
			client.onState(ChatsSocketConnectionStatus.Connecting, () => {
				void client.disconnect();
			});
			const connecting = client.connect();
			const outcome = expect(connecting).rejects.toThrow('socket disconnected');
			const socket = latestSocket();

			await outcome;
			socket.onopen?.();
			await flushPromises();

			expect(socket.close).toHaveBeenCalled();
			expect(socket.send).not.toHaveBeenCalled();
			expect(client.connectionState).toBe(
				ChatsSocketConnectionStatus.Disconnected,
			);
		});
	});
	describe('throwing state subscribers', () => {
		it('still authenticates when a Connected subscriber throws', async () => {
			const consoleError = vi
				.spyOn(console, 'error')
				.mockImplementation(() => {});
			const client = createChatsSocketClient(clientConfigs());
			client.onState(ChatsSocketConnectionStatus.Connected, () => {
				throw new Error('subscriber failed');
			});

			const connecting = client.connect();
			const socket = latestSocket();
			await answer(socket);

			await expect(connecting).resolves.toBeUndefined();
			expect(socket.send).toHaveBeenCalled();
			expect(consoleError).toHaveBeenCalled();
		});

		it('does not reject connect() with a Connecting subscriber error', async () => {
			vi.spyOn(console, 'error').mockImplementation(() => {});
			const client = createChatsSocketClient(clientConfigs());
			client.onState(ChatsSocketConnectionStatus.Connecting, () => {
				throw new Error('subscriber failed');
			});

			const connecting = client.connect();
			await answer(latestSocket());

			await expect(connecting).resolves.toBeUndefined();
		});

		it('tells the next state subscriber when one throws', async () => {
			vi.spyOn(console, 'error').mockImplementation(() => {});
			const client = createChatsSocketClient(clientConfigs());
			const next = vi.fn();
			client.onState(ChatsSocketConnectionStatus.Connecting, () => {
				throw new Error('subscriber failed');
			});
			client.onState(ChatsSocketConnectionStatus.Connecting, next);

			const connecting = client.connect();
			await answer(latestSocket());
			await connecting;

			expect(next).toHaveBeenCalledTimes(1);
		});
	});

	describe('throwing message subscribers', () => {
		it('tells the next subscriber of the same event when one throws', async () => {
			const consoleError = vi
				.spyOn(console, 'error')
				.mockImplementation(() => {});
			const client = await connectedClient();
			const next = vi.fn();
			client.onMessage(ChatsSocketMessage.ThreadTagsChanged, () => {
				throw new Error('app bug');
			});
			client.onMessage(ChatsSocketMessage.ThreadTagsChanged, next);

			latestSocket().onmessage?.({
				data: JSON.stringify({
					payload: {
						thread_tags_changed_event: {
							thread_id: 't-1',
							tags: [
								'vip',
							],
						},
					},
				}),
			});

			expect(next).toHaveBeenCalledWith(
				expect.objectContaining({
					threadId: 't-1',
				}),
			);
			expect(consoleError).toHaveBeenCalledTimes(1);
		});

		it('stops calling a subscriber after its unsubscribe', async () => {
			const client = await connectedClient();
			const subscriber = vi.fn();
			const unsubscribe = client.onMessage(
				ChatsSocketMessage.ThreadTagsChanged,
				subscriber,
			);
			unsubscribe();

			latestSocket().onmessage?.({
				data: JSON.stringify({
					payload: {
						thread_tags_changed_event: {
							thread_id: 't-1',
						},
					},
				}),
			});

			expect(subscriber).not.toHaveBeenCalled();
		});
	});

	describe('server events', () => {
		it('hands out a created thread as the socket sends it, with the thread methods', async () => {
			const client = await connectedClient();
			const created = vi.fn();
			client.onMessage(ChatsSocketMessage.ThreadCreated, created);

			latestSocket().onmessage?.({
				data: JSON.stringify({
					payload: {
						thread_created_event: {
							id: 't-1',
							domain_id: 1,
							created_at: 5000,
							subject: 'Order',
							type: 'chat',
							members: [
								{
									id: 'mem-1',
									contact: {
										sub: 'sub-1',
										name: 'Ann',
									},
									role: 'ROLE_MEMBER',
								},
							],
						},
					},
				}),
			});

			const [thread] = created.mock.calls[0];
			expect(thread).toMatchObject({
				id: 't-1',
				createdAt: 5000,
				subject: 'Order',
				members: [
					{
						id: 'mem-1',
						contact: {
							sub: 'sub-1',
							name: 'Ann',
						},
						role: 'ROLE_MEMBER',
					},
				],
			});
			expect(typeof thread.fetchMessageHistory).toBe('function');
			expect(typeof thread.markRead).toBe('function');
		});

		it('keeps variable names as sent and camelCases the rest', async () => {
			const client = await connectedClient();
			const variableSet = vi.fn();
			client.onMessage(ChatsSocketMessage.VariableSet, variableSet);

			latestSocket().onmessage?.({
				data: JSON.stringify({
					payload: {
						variable_set_event: {
							action: 'set',
							variables: {
								customer_name: {
									value: {
										order_id: 1,
									},
									set_by: 'u-1',
									set_at: '1',
								},
							},
						},
					},
				}),
			});

			expect(variableSet).toHaveBeenCalledWith({
				action: 'set',
				variables: {
					customer_name: {
						value: {
							order_id: 1,
						},
						setBy: 'u-1',
						setAt: '1',
					},
				},
			});
		});

		it('emits a pressed button from interactive_callback_event', async () => {
			const client = await connectedClient();
			const callback = vi.fn();
			client.onMessage(ChatsSocketMessage.InteractiveCallback, callback);

			latestSocket().onmessage?.({
				data: JSON.stringify({
					payload: {
						interactive_callback_event: {
							thread_id: 't-1',
							message_id: 'm-1',
							button_code: 'yes',
							callback_data: 'data',
							reacted_at: 1794926455713,
							reacted_by: {
								id: 'member-1',
								role: 'ROLE_MEMBER',
								contact: {
									sub: 'sub-1',
									type: 'portal',
									is_bot: false,
								},
							},
						},
					},
				}),
			});

			expect(callback).toHaveBeenCalledWith({
				threadId: 't-1',
				messageId: 'm-1',
				buttonCode: 'yes',
				callbackData: 'data',
				reactedAt: 1794926455713,
				reactedBy: {
					id: 'member-1',
					role: 'ROLE_MEMBER',
					contact: {
						sub: 'sub-1',
						type: 'portal',
						isBot: false,
					},
				},
			});
		});

		it('emits a message status change with camelCased fields', async () => {
			const client = await connectedClient();
			const status = vi.fn();
			client.onMessage(ChatsSocketMessage.MessageStatus, status);

			latestSocket().onmessage?.({
				data: JSON.stringify({
					payload: {
						message_status_event: {
							thread_id: 't-1',
							status: 'read',
							up_to_seq: 7,
							unread_count: 0,
							occurred_at: 2,
						},
					},
				}),
			});

			expect(status).toHaveBeenCalledWith({
				threadId: 't-1',
				status: 'read',
				upToSeq: 7,
				unreadCount: 0,
				occurredAt: 2,
			});
		});
	});
});
