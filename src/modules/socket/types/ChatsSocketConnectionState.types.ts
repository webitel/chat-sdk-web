import type { ChatsSocketConnectionStatus } from '../enums/ChatsSocketConnectionStatus.enum';

/** Emitted when the client enters a given connection state. */
export type ChatsSocketConnectionStateChangePayload = {
	previous: ChatsSocketConnectionStatus;
};

export type ChatsSocketConnectionStatePayloadMap = {
	[K in ChatsSocketConnectionStatus]: ChatsSocketConnectionStateChangePayload;
};

export type IChatsSocketClientStateSubscriber = (
	payload: ChatsSocketConnectionStateChangePayload,
) => unknown;

/** Emitted when the server answers again after a drop, or after `reconnect()`. */
export type ChatsSocketReconnectedPayload = {
	/** connect attempts this outage took, including the answered one */
	attempt: number;
};

export type IChatsSocketClientReconnectedSubscriber = (
	payload: ChatsSocketReconnectedPayload,
) => unknown;

/**
 * Where the connection is, in one object: the status plus what a UI needs
 * to tell "connecting", "signing in" and "reconnecting in 8 s" apart. A new
 * object only when one of its fields changed.
 */
export interface ChatsSocketConnection {
	readonly status: ChatsSocketConnectionStatus;
	/**
	 * The server accepted the socket (`connectedEvent`): the token was taken
	 * and events flow. `status` is `connected` as soon as the socket opens, so
	 * `connected` without `authenticated` is "signing in".
	 */
	readonly authenticated: boolean;
	/**
	 * Trying to get a connection back without the app asking: a retry is
	 * pending, or a retry or `reconnect()` is running. Not on the first
	 * `connect()` attempt, and not after `disconnect()`.
	 */
	readonly reconnecting: boolean;
	/** attempts made for the current outage; 0 once the server answered */
	readonly attempt: number;
	/** Unix ms the pending retry runs at, while one is pending */
	readonly nextRetryAt?: number;
}

export type IChatsSocketClientConnectionSubscriber = (
	connection: ChatsSocketConnection,
) => unknown;
