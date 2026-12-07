import type { ServiceConfig, SocketConfig } from '../../configs';

export type ChatsSocketClientOptions = {
	socketConfig: SocketConfig;
	serviceConfig: ServiceConfig;
	/**
	 * An attempt the server has not answered with `connectedEvent` within this
	 * many ms fails, and is retried unless `reconnect` is `false` (default 10s).
	 * It includes resolving an `accessToken` getter. `0` or `Infinity` turns
	 * the timeout off.
	 */
	connectTimeout?: number;
	/**
	 * Follow the browser's `offline` / `online` events (default `false`): going
	 * offline drops the socket right away — the TCP stack often notices a dead
	 * network late — and coming back online runs a pending retry immediately,
	 * with the backoff started over. Has no effect without a browser `window`
	 * (Node, SSR, workers, React Native). Listeners stay until `disconnect()`.
	 */
	followBrowserNetwork?: boolean;
	/**
	 * Run a pending retry as soon as the page becomes visible again
	 * (`visibilitychange`; default `true`), instead of waiting out the backoff
	 * — up to `maxDelay`, and longer while hidden tabs' timers are throttled.
	 * A connected socket is left alone. Has no effect without a browser
	 * `document`. Listeners stay until `disconnect()`.
	 */
	followPageVisibility?: boolean;
	/**
	 * A dropped socket — or a first `connect()` that failed — is connected again
	 * after `initialDelay` (default 1s), doubling up to `maxDelay` (default 30s)
	 * while attempts fail. Retries never give up on their own: call
	 * `disconnect()` when the socket is no longer needed. `false` turns this off.
	 */
	/**
	 * Ack every `ThreadMessage` to the server once subscribers have had it
	 * (default `true`). The server counts a message as delivered, and moves
	 * the sender's `delivered` status, only on an ack; without it, recipients
	 * may also get push notifications for messages already on screen. `false`
	 * for clients that must not confirm delivery, such as an observer.
	 */
	ackDelivery?: boolean;
	reconnect?:
		| false
		| {
				initialDelay?: number;
				maxDelay?: number;
		  };
};
