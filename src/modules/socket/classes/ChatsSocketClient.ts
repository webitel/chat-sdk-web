import mitt from 'mitt';

import type { ServiceConfig, SocketConfig } from '../../configs';
import { resolveSocketUrl } from '../../configs/socketConfig/SocketConfig.class';
import { ChatsSocketConnectionStatus } from '../enums/ChatsSocketConnectionStatus.enum';
import { ChatsSocketMessage } from '../enums/ChatsSocketMessage.enum';
import { BrowserNetworkWatcher } from '../modules/browserNetwork/classes/BrowserNetworkWatcher.class';
import { PageVisibilityWatcher } from '../modules/pageVisibility/classes/PageVisibilityWatcher.class';
import { RetryScheduler } from '../modules/reconnect/classes/RetryScheduler.class';
import { toRetryPolicy } from '../modules/reconnect/utils/toRetryPolicy';
import type { ChatsSocketClientEventPayloadMap } from '../types/ChatsSocketClientEventsPayload.types';
import type { ChatsSocketClientOptions } from '../types/ChatsSocketClientOptions.types';
import type {
	ChatsSocketConnection,
	ChatsSocketConnectionStatePayloadMap,
	ChatsSocketReconnectedPayload,
	IChatsSocketClientConnectionSubscriber,
	IChatsSocketClientReconnectedSubscriber,
	IChatsSocketClientStateSubscriber,
} from '../types/ChatsSocketConnectionState.types';
import { camelizeSocketPayload } from '../utils/camelizeSocketPayload';
import { notifySafely } from '../utils/notifySafely';
import { processSocketEventPayload } from '../utils/processSocketEventPayload';
import {
	DEFAULT_CONNECT_TIMEOUT,
	toConnectTimeout,
} from '../utils/toConnectTimeout';

export interface IChatsSocketClient {
	/** The current connection state; `onState` tells when it changes. */
	readonly connectionState: ChatsSocketConnectionStatus;
	connect: () => Promise<void>;
	/** Closes the socket and stops retrying; resolves once closed. */
	disconnect: () => Promise<void>;
	reconnect: () => Promise<void>;
	/** Returns a function that removes this subscriber. */
	onMessage: (
		event: ChatsSocketMessage,
		callback: IChatsSocketClientEventSubscriber,
	) => ChatsSocketUnsubscribe;
	/** Returns a function that removes this subscriber. */
	onState: (
		state: ChatsSocketConnectionStatus,
		callback: IChatsSocketClientStateSubscriber,
	) => ChatsSocketUnsubscribe;
	/** Returns a function that removes this subscriber. */
	onReconnected: (
		callback: IChatsSocketClientReconnectedSubscriber,
	) => ChatsSocketUnsubscribe;
	/** The connection now: status, signed in or not, reconnecting, next retry. */
	getConnection: () => ChatsSocketConnection;
	/**
	 * Called with the new `getConnection()` each time any of its fields
	 * changes. Returns a function that removes this subscriber.
	 */
	onConnectionChange: (
		callback: IChatsSocketClientConnectionSubscriber,
	) => ChatsSocketUnsubscribe;
	/**
	 * Confirms delivery to the server. Live messages are acked by the client
	 * itself (`ackDelivery`); call this for messages fetched over REST, by
	 * thread and `seq`: everything up to that `seq` counts as delivered.
	 * Returns `false` when the socket is not connected and accepted.
	 */
	ack: (target: ChatsSocketAckTarget) => boolean;
}

/** What `ack()` confirms: one live event by its envelope id, or a thread up to a `seq`. */
export type ChatsSocketAckTarget =
	| {
			eventId: string;
	  }
	| {
			threadId: string;
			seq: number;
	  };

/** Removes the subscriber it was returned for; calling it again does nothing. */
export type ChatsSocketUnsubscribe = () => void;

export type IChatsSocketClientEventSubscriber = (
	data: unknown, // todo
	// rawData: EventPayload, // todo: should i emit raw data too ??
) => unknown;

class ChatsSocketClient implements IChatsSocketClient {
	private emitter = mitt<ChatsSocketClientEventPayloadMap>();
	private stateEmitter = mitt<ChatsSocketConnectionStatePayloadMap>();
	private reconnectedEmitter = mitt<{
		reconnected: ChatsSocketReconnectedPayload;
	}>();
	private connectionEmitter = mitt<{
		change: ChatsSocketConnection;
	}>();
	private connection: ChatsSocketConnection = {
		status: ChatsSocketConnectionStatus.Idle,
		authenticated: false,
		reconnecting: false,
		attempt: 0,
	};

	private socketConfig: SocketConfig;
	private serviceConfig: ServiceConfig;

	private ws: WebSocket | null = null;
	/** rejects the `connect()` call still waiting for `connectedEvent` */
	private rejectAttempt: ((error: Error) => void) | null = null;
	/** null: no timeout */
	private connectTimeout: number | null;
	private connectTimer: ReturnType<typeof setTimeout> | null = null;
	private retries: RetryScheduler;
	/** attempts made for the current outage */
	private attempt = 0;
	private network: BrowserNetworkWatcher | null;
	private visibility: PageVisibilityWatcher | null;
	private ackDelivery: boolean;
	/** the socket the server accepted (`connectedEvent`); commands go only to it */
	private acceptedSocket: WebSocket | null = null;

	private wsConnectionState: ChatsSocketConnectionStatus =
		ChatsSocketConnectionStatus.Idle;

	constructor({
		socketConfig,
		serviceConfig,
		connectTimeout = DEFAULT_CONNECT_TIMEOUT,
		reconnect,
		followBrowserNetwork = false,
		followPageVisibility = true,
		ackDelivery = true,
	}: ChatsSocketClientOptions) {
		this.ackDelivery = ackDelivery;
		this.socketConfig = socketConfig;
		this.serviceConfig = serviceConfig;
		this.connectTimeout = toConnectTimeout(connectTimeout);
		this.retries = new RetryScheduler(
			reconnect === false ? null : toRetryPolicy(reconnect ?? {}),
			() => {
				this.attempt += 1;
				void this.retry();
			},
		);
		this.network = followBrowserNetwork
			? new BrowserNetworkWatcher({
					// the TCP stack often notices a dead network late
					onOffline: () => {
						if (this.ws) {
							this.failAttempt(new Error('browser went offline'));
						}
					},
					// a pending retry means the client still wants the socket: run it
					// now. A returning network is a fresh start — `online` often fires
					// before DNS or a VPN is up, and a failed first try must not wait
					// out the grown backoff.
					onOnline: () => {
						if (this.retries.isPending) {
							this.retries.runNow();
						}
					},
				})
			: null;
		this.visibility = followPageVisibility
			? new PageVisibilityWatcher({
					// a hidden tab's timers are throttled, and the user is back now:
					// run a pending retry instead of waiting out the backoff. A live
					// socket is left alone; there is no ping to check it with.
					onVisible: () => {
						if (this.retries.isPending) {
							this.retries.runNow();
						}
					},
				})
			: null;
	}

	get connectionState(): ChatsSocketConnectionStatus {
		return this.wsConnectionState;
	}

	private setConnectionState(next: ChatsSocketConnectionStatus): void {
		const previous = this.wsConnectionState;
		if (previous !== next) {
			this.wsConnectionState = next;
			notifySafely(() => {
				this.stateEmitter.emit(next, {
					previous,
				});
			});
		}
		// a retry may have been scheduled without a status change
		this.updateConnection();
	}

	/** Emits `getConnection()` when one of its fields changed. */
	private updateConnection(): void {
		const authenticated = this.ws !== null && this.acceptedSocket === this.ws;
		const nextRetryAt = this.retries.nextAt;
		const next: ChatsSocketConnection = {
			status: this.wsConnectionState,
			authenticated,
			reconnecting:
				!authenticated &&
				(this.retries.isPending || (this.attempt > 0 && this.ws !== null)),
			attempt: this.attempt,
			...(nextRetryAt !== null && {
				nextRetryAt,
			}),
		};
		const current = this.connection;
		if (
			current.status === next.status &&
			current.authenticated === next.authenticated &&
			current.reconnecting === next.reconnecting &&
			current.attempt === next.attempt &&
			current.nextRetryAt === next.nextRetryAt
		) {
			return;
		}
		this.connection = next;
		notifySafely(() => {
			this.connectionEmitter.emit('change', next);
		});
	}

	async connect(): Promise<void> {
		this.network?.start();
		this.visibility?.start();
		return this.openSocket({
			isRetry: false,
		});
	}

	/**
	 * Connects again right away, without waiting for a pending retry; resolves
	 * once the server answers, which fires `onReconnected`. With
	 * `reconnect: false` a failed call just rejects and nothing retries.
	 */
	async reconnect(): Promise<void> {
		this.network?.start();
		this.visibility?.start();
		this.attempt += 1;
		return this.openSocket({
			isRetry: true,
		});
	}

	/**
	 * Every attempt gets its own socket. Handlers of a socket that is no longer
	 * `this.ws` return early, so a replaced socket never changes state.
	 *
	 * State subscribers may call back into the client (an app's own retry
	 * loop does), so every state change is emitted after the bookkeeping.
	 */
	private openSocket({ isRetry }: { isRetry: boolean }): Promise<void> {
		this.retries.cancel();
		this.dropSocket(new Error('socket connect superseded'));

		return new Promise((resolve, reject) => {
			this.rejectAttempt = reject;

			const socket = new WebSocket(resolveSocketUrl(this.socketConfig.baseUrl));
			this.ws = socket;
			// a server that opens the socket but never answers would stall retries
			if (this.connectTimeout !== null) {
				this.connectTimer = setTimeout(() => {
					if (socket !== this.ws) {
						return;
					}
					this.failAttempt(new Error('socket connect timed out'));
				}, this.connectTimeout);
			}

			socket.onopen = () => {
				void this.authenticate(socket);
			};
			socket.onerror = () => {
				if (socket !== this.ws) {
					return;
				}
				this.rejectPendingAttempt(new Error('failed to connect to socket'));
				// a drop reports both error and close; the scheduler keeps one retry
				this.retries.schedule();
				this.setConnectionState(ChatsSocketConnectionStatus.Error);
			};
			socket.onclose = () => {
				if (socket !== this.ws) {
					return;
				}
				this.failAttempt(new Error('socket disconnected'));
			};
			// a server may repeat connectedEvent; only the first one answers the attempt
			let answered = false;
			socket.onmessage = (event) => {
				if (socket !== this.ws) {
					return;
				}
				const message = this.parseMessage(event);
				if (!message) {
					return;
				}

				const answers =
					message.eventName === ChatsSocketMessage.Connected && !answered;
				const attempt = this.attempt;
				if (answers) {
					answered = true;
					this.acceptedSocket = socket;
					this.markAnswered();
					resolve();
				}

				notifySafely(() => {
					this.emitter.emit(message.eventName, message.eventPayload);
				});

				// delivered once the app has had it; a subscriber may have dropped the socket
				if (
					this.ackDelivery &&
					message.eventName === ChatsSocketMessage.ThreadMessage &&
					message.envelopeId
				) {
					this.ack({
						eventId: message.envelopeId,
					});
				}

				// last, and only if no subscriber dropped or replaced the socket meanwhile
				if (answers && isRetry && socket === this.ws) {
					this.reconnectedEmitter.emit('reconnected', {
						attempt,
					});
				}
			};

			this.setConnectionState(ChatsSocketConnectionStatus.Connecting);
		});
	}

	private async authenticate(socket: WebSocket): Promise<void> {
		if (socket !== this.ws) {
			return;
		}
		this.setConnectionState(ChatsSocketConnectionStatus.Connected);
		// a subscriber may have disconnected; a getter can be a network call
		if (socket !== this.ws) {
			return;
		}

		let accessToken: string;
		try {
			accessToken = await this.resolveAccessToken();
		} catch (err) {
			if (socket === this.ws) {
				this.failAttempt(err instanceof Error ? err : new Error(String(err)));
			}
			return;
		}
		// the socket may have been replaced or dropped while the token resolved
		if (socket !== this.ws) {
			return;
		}
		const { clientId } = this.socketConfig;
		socket.send(
			JSON.stringify({
				'x-webitel-access': accessToken,
				...(clientId && {
					'x-webitel-client': clientId,
				}),
			}),
		);
	}

	/** Read on every attempt, so a reconnect authenticates with the current token. */
	private async resolveAccessToken(): Promise<string> {
		const { accessToken } = this.socketConfig;
		return typeof accessToken === 'function'
			? await accessToken()
			: accessToken;
	}

	/** Parse failures are reported as an SDK `Error` message and dropped. */
	private parseMessage(event: MessageEvent):
		| (ReturnType<typeof processSocketEventPayload> & {
				/** the frame's envelope id, which a live client acks by */
				envelopeId?: string;
		  })
		| null {
		try {
			const frame = JSON.parse(event.data) as {
				id?: string;
				payload?: Record<string, unknown>;
			};

			return {
				...processSocketEventPayload(
					camelizeSocketPayload(frame.payload ?? {}),
					{
						serviceConfig: this.serviceConfig,
					},
				),
				envelopeId: typeof frame.id === 'string' ? frame.id : undefined,
			};
		} catch (err) {
			notifySafely(() => {
				this.emitter.emit(ChatsSocketMessage.Error, {
					code: -1,
					message:
						'SDK failed to parse incoming socket event. Check "details.cause" for the original error.',
					details: {
						cause: err instanceof Error ? err.message : String(err),
					},
				});
			});
			return null;
		}
	}

	/** The server answered the attempt with `connectedEvent`. */
	private markAnswered(): void {
		this.clearConnectTimer();
		this.rejectAttempt = null;
		this.retries.restart();
		this.attempt = 0;
		this.updateConnection();
	}

	/** Forgets the current socket and fails the attempt still waiting on it. */
	private dropSocket(error: Error): void {
		this.clearConnectTimer();
		this.rejectPendingAttempt(error);
		const socket = this.ws;
		if (!socket) {
			return;
		}
		// cleared before close(): the socket's own close event must read as stale
		this.ws = null;
		this.acceptedSocket = null;
		socket.close();
	}

	private failAttempt(error: Error): void {
		this.dropSocket(error);
		this.retries.schedule();
		this.setConnectionState(ChatsSocketConnectionStatus.Disconnected);
	}

	private rejectPendingAttempt(error: Error): void {
		this.rejectAttempt?.(error);
		this.rejectAttempt = null;
	}

	private async retry(): Promise<void> {
		try {
			await this.openSocket({
				isRetry: true,
			});
		} catch {
			// a failed attempt schedules the next one itself
		}
	}

	private clearConnectTimer(): void {
		if (this.connectTimer) {
			clearTimeout(this.connectTimer);
		}
		this.connectTimer = null;
	}

	async disconnect(): Promise<void> {
		this.network?.stop();
		this.visibility?.stop();
		// the dropped socket's handlers read as stale, so only a pending retry
		// can still reconnect it
		this.retries.cancel();
		this.retries.restart();
		this.attempt = 0;
		this.dropSocket(new Error('socket disconnected'));
		this.setConnectionState(ChatsSocketConnectionStatus.Disconnected);
	}

	ack(target: ChatsSocketAckTarget): boolean {
		const socket = this.ws;
		if (!socket || socket !== this.acceptedSocket) {
			return false;
		}
		socket.send(
			JSON.stringify(
				'eventId' in target
					? {
							type: 'ack',
							event_id: target.eventId,
						}
					: {
							type: 'ack',
							thread_id: target.threadId,
							seq: target.seq,
						},
			),
		);
		return true;
	}

	/**
	 * A subscriber that throws is logged and does not affect the others: the
	 * SDK's own stores (timeline, previews, typing) listen on the same events.
	 */
	onMessage(
		event: ChatsSocketMessage,
		callback: IChatsSocketClientEventSubscriber,
	): ChatsSocketUnsubscribe {
		const handler = (payload: unknown) => {
			notifySafely(() => {
				callback(payload);
			});
		};
		this.emitter.on(event, handler);
		return () => {
			this.emitter.off(event, handler);
		};
	}

	getConnection(): ChatsSocketConnection {
		return this.connection;
	}

	/**
	 * Called with the new `getConnection()` on every change of its fields:
	 * status, signed in, reconnecting, attempt, next retry. A subscriber that
	 * throws is logged and does not affect the others.
	 */
	onConnectionChange(
		callback: IChatsSocketClientConnectionSubscriber,
	): ChatsSocketUnsubscribe {
		const handler = (connection: ChatsSocketConnection) => {
			notifySafely(() => {
				callback(connection);
			});
		};
		this.connectionEmitter.on('change', handler);
		return () => {
			this.connectionEmitter.off('change', handler);
		};
	}

	/** A subscriber that throws is logged and does not affect the others. */
	onState(
		state: ChatsSocketConnectionStatus,
		callback: IChatsSocketClientStateSubscriber,
	): ChatsSocketUnsubscribe {
		const handler: IChatsSocketClientStateSubscriber = (payload) => {
			notifySafely(() => {
				callback(payload);
			});
		};
		this.stateEmitter.on(state, handler);
		return () => {
			this.stateEmitter.off(state, handler);
		};
	}

	/**
	 * Called each time the server answers again after the socket dropped, and
	 * after every answered `reconnect()` — never for `connect()`. Anything sent
	 * while the socket was down was not pushed: this is the moment to catch up.
	 * A subscriber that throws is logged and does not affect the others.
	 */
	onReconnected(
		callback: IChatsSocketClientReconnectedSubscriber,
	): ChatsSocketUnsubscribe {
		// isolated per subscriber: one app's bug must not cancel another's catch-up
		const handler = (payload: ChatsSocketReconnectedPayload) => {
			notifySafely(() => {
				callback(payload);
			});
		};
		this.reconnectedEmitter.on('reconnected', handler);
		return () => {
			this.reconnectedEmitter.off('reconnected', handler);
		};
	}
}

export function createChatsSocketClient(
	options: ChatsSocketClientOptions,
): ChatsSocketClient {
	return new ChatsSocketClient(options);
}
