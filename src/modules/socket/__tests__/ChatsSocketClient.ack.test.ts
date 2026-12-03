import { describe, expect, it } from 'vitest';
import { createChatsSocketClient } from '../classes/ChatsSocketClient';
import { ChatsSocketMessage } from '../enums/ChatsSocketMessage.enum';
import {
	clientConfigs,
	connectedClient,
	latestSocket,
	setupSocketTestEnvironment,
} from './helpers/socketTestUtils';

setupSocketTestEnvironment();

const frame = (id: string | undefined, payload: Record<string, unknown>) => ({
	data: JSON.stringify({
		...(id && {
			id,
		}),
		payload,
	}),
});

const messageFrame = (id?: string) =>
	frame(id, {
		message_event: {
			id: 'm-1',
			thread_id: 't-1',
			type: 'text',
			body: 'hi',
			seq: 3,
		},
	});

/** the frames the client sent after its auth frame, parsed */
const commands = () =>
	latestSocket()
		.send.mock.calls.map(([data]) => JSON.parse(data as string))
		.filter((sent) => !('x-webitel-access' in sent));

describe('createChatsSocketClient delivery acks', () => {
	it('acks a message by its envelope id after subscribers had it', async () => {
		const client = await connectedClient();
		const order: string[] = [];
		client.onMessage(ChatsSocketMessage.ThreadMessage, () => {
			order.push(`subscriber, acks so far: ${commands().length}`);
		});

		latestSocket().onmessage?.(messageFrame('env-1'));

		expect(order).toEqual([
			'subscriber, acks so far: 0',
		]);
		expect(commands()).toEqual([
			{
				type: 'ack',
				event_id: 'env-1',
			},
		]);
	});

	it('does not ack other events, frames without an id, or with ackDelivery off', async () => {
		await connectedClient();
		latestSocket().onmessage?.(
			frame('env-2', {
				typing_event: {
					thread_id: 't-1',
					timeout_ms: 5000,
				},
			}),
		);
		latestSocket().onmessage?.(messageFrame());
		expect(commands()).toEqual([]);

		await connectedClient({
			ackDelivery: false,
		});
		latestSocket().onmessage?.(messageFrame('env-3'));
		expect(commands()).toEqual([]);
	});

	it('does not ack when a subscriber disconnected the socket', async () => {
		const client = await connectedClient();
		const socket = latestSocket();
		client.onMessage(ChatsSocketMessage.ThreadMessage, () => {
			client.disconnect();
		});

		socket.onmessage?.(messageFrame('env-4'));

		expect(
			socket.send.mock.calls.filter(([data]) => String(data).includes('"ack"')),
		).toEqual([]);
	});

	it('ack() confirms a thread up to a seq, and returns false until the server accepted the socket', async () => {
		const pending = createChatsSocketClient(clientConfigs());
		expect(
			pending.ack({
				threadId: 't-1',
				seq: 1,
			}),
		).toBe(false);
		void pending.connect().catch(() => {});
		latestSocket().onopen?.();
		expect(
			pending.ack({
				threadId: 't-1',
				seq: 1,
			}),
		).toBe(false);
		pending.disconnect();

		const client = await connectedClient();
		expect(
			client.ack({
				threadId: 't-1',
				seq: 7,
			}),
		).toBe(true);
		expect(commands()).toEqual([
			{
				type: 'ack',
				thread_id: 't-1',
				seq: 7,
			},
		]);

		client.disconnect();
		expect(
			client.ack({
				eventId: 'env-5',
			}),
		).toBe(false);
	});
});
