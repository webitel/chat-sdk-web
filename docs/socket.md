English | [Українська](uk/socket.md)

# Chats socket

Real-time chat events (new, edited and deleted messages, read receipts,
reactions, typing, new threads, membership changes) arrive
over one WebSocket per user. `createChatsSocketClient` opens it, keeps it
connected, and hands you typed events.

- [Quick start](#quick-start)
- [Events](#events)
- [Options](#options)
- [Connection states](#connection-states)
- [Reconnecting](#reconnecting)
- [Catching up after a reconnect](#catching-up-after-a-reconnect)
- [Access tokens](#access-tokens)
- [Browser offline / online](#browser-offline--online)
- [Returning to the tab](#returning-to-the-tab)
- [Delivery acknowledgements](#delivery-acknowledgements)
- [Unsubscribing](#unsubscribing)
- [Errors](#errors)
- [FAQ](#faq)

## Quick start

```ts
import {
	ChatsSocketMessage,
	createChatsSocketClient,
	createServiceConfig,
	createSocketConfig,
	type ISocketMessage,
} from '@webitel/chat-web-sdk';

const serviceConfig = createServiceConfig({
	baseUrl: 'https://your-host/api',
	accessToken: () => auth.token,
});

const socket = createChatsSocketClient({
	socketConfig: createSocketConfig({
		baseUrl: 'wss://your-host/chat/ws',
		accessToken: () => auth.token, // read again on every (re)connect
	}),
	serviceConfig,
});

socket.onMessage(ChatsSocketMessage.ThreadMessage, (data) => {
	const message = data as ISocketMessage;
	// render it
});

socket.onReconnected(() => {
	// the socket was down: fetch what you missed (see below)
});

await socket.connect();

// when the user logs out / the page no longer needs chats:
await socket.disconnect();
```

`connect()` resolves once the server has accepted the connection (its
`connectedEvent`), not merely when the socket opens.

## Events

Subscribe with `socket.onMessage(ChatsSocketMessage.X, callback)`. The
callback receives the payload as `unknown`: cast it to the type below. Payload
fields are camelCased; the payload types named below are exported from the
package root (`Connected`, `Disconnected` and `Error` are plain objects).

| `ChatsSocketMessage`            | Payload                                                          | Means                                                                                                          | Handle                                                                                                                                                                                                                                                                      |
| ------------------------------- | ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Connected`                     | `{ ok, connectionId, serverVersion, updatesCursor? }`            | The server accepted the socket.                                                                                | `updatesCursor` equal to your saved one: nothing was missed; otherwise catch up with `fetchUpdates(savedCursor)` ([updates](updates.md)).                                                                                                                                   |
| `Disconnected`                  | `{ code, reason, status }`                                       | The server is about to close the socket.                                                                       | Usually nothing: the client reconnects by itself, unless created with `reconnect: false`. It retries whatever the `status`: on `UNAUTHORIZED` make sure the token getter returns a fresh token; on `FORBIDDEN` / `EVICTED` call `disconnect()` if this session should stop. |
| `Resync`                        | `SocketResyncEventPayload`                                       | Live events for this connection were dropped.                                                                  | Catch up with `fetchUpdates(cursor)` (your saved cursor when missing); see [updates](updates.md).                                                                                                                                                                           |
| `ThreadMessage`                 | `ISocketMessage`                                                 | A new message, in the socket's shape: `createdAt` in Unix ms, `type` as `text` / `image` / ….                  | Add it to its thread. History returns `IMessage`: `toChatMessage` turns both into one shape ([timeline](timeline.md)).                                                                                                                                                      |
| `MessageEdited`                 | `SocketMessageEditedEventPayload`                                | A message's content changed.                                                                                   | Replace the content of the message matched by `id`; ignore an older `version`.                                                                                                                                                                                              |
| `MessageDeleted`                | `SocketMessageDeletedEventPayload`                               | A message was deleted.                                                                                         | Remove the message matched by `id`. With `replacedBy`, a failed message was replaced by its retry: drop it without a tombstone.                                                                                                                                             |
| `MessageStatus`                 | `SocketMessageStatusEventPayload`                                | Messages were `delivered` / `read` up to `upToSeq`, or `messageId` `failed`.                                   | Update the status of those messages.                                                                                                                                                                                                                                        |
| `MessageReaction`               | `SocketMessageReactionEventPayload`                              | A message's reactions changed.                                                                                 | Replace its whole reaction bar; `[]` means none left.                                                                                                                                                                                                                       |
| `Typing`                        | `SocketTypingEventPayload`                                       | Someone is typing.                                                                                             | Show "…is typing", hide it after `timeoutMs`.                                                                                                                                                                                                                               |
| `ThreadCreated`                 | `ISocketThread`                                                  | A thread the user is in was created, in the socket's shape: `createdAt` in Unix ms, `members` as peers.        | Add it to the thread list; fetch it for `lastMsg`, `unreadCount` and the rest.                                                                                                                                                                                              |
| `MemberAdded` / `MemberLeft`    | `SocketMemberAddedEventPayload` / `SocketMemberLeftEventPayload` | A member joined or left a thread; every member receives it. `contactId` is who, `action` is `joined` / `left`. | When `contactId` is the user: add the thread to, or drop it from, the thread list. Otherwise update its members.                                                                                                                                                            |
| `ThreadTagsChanged`             | `SocketThreadTagsChangedEventPayload`                            | The user's own tags on a thread changed (e.g. snooze).                                                         | Replace the tags you hold; `[]` means none.                                                                                                                                                                                                                                 |
| `InteractiveCallback`           | `SocketInteractiveCallbackEventPayload`                          | A participant pressed an interactive button.                                                                   | —                                                                                                                                                                                                                                                                           |
| `VariableSet` / `VariableFlush` | `SocketVariablesEventPayload`                                    | Thread variables were set or removed. Names are kept as sent.                                                  | The server does not say which thread: refetch the variables you show.                                                                                                                                                                                                       |
| `Error`                         | `{ code, message, details }`                                     | A server error, or a frame the SDK failed to parse or does not know (`code: -1`).                              | For `code: -1`, see `details.cause`; `Unknown event:` means update the SDK.                                                                                                                                                                                                 |

Most events have a sending side in the REST API: `message.edit()`,
`delete()`, `react()`, `markRead()`, `sendInteractiveCallback()`,
`thread.sendTyping()`, `addTag()` and the rest. See [messages](messages.md)
and [threads](threads.md); [updates](updates.md) is the catch-up.
To have a thread's messages kept up to date from all of these, use the
[thread timeline](timeline.md).

`Ack` and `Ping` are reserved: the current server does not send them. An event
this SDK does not know yet reaches `Error` subscribers as a parse failure
(`code: -1`, `details.cause` starting with `Unknown event:`); update the SDK to
receive it.

```ts
socket.onMessage(ChatsSocketMessage.MessageEdited, (data) => {
	const edit = data as SocketMessageEditedEventPayload;
	messages.replace(edit.id, edit.body);
});
```

## Options

Everything besides the two configs is optional.

| Option                   | Default | What it does                                                                                                                                                                                                 |
| ------------------------ | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `socketConfig`           | —       | `createSocketConfig({ baseUrl, accessToken })`. `baseUrl` is a `ws(s)` URL or a path (`/im/ws`) on the page's host; `http(s)` opens as `ws(s)`. `accessToken` is a string, a getter, or an async getter.     |
| `serviceConfig`          | —       | `createServiceConfig(...)`; used to turn socket payloads into SDK entities (`ISocketMessage`, `IThread`).                                                                                                    |
| `reconnect`              | on      | `false` turns automatic reconnect off. `{ initialDelay, maxDelay }` tunes the backoff (ms). A delay that is not a positive number falls back to its default.                                                 |
| `reconnect.initialDelay` | `1000`  | Wait before the first retry after a drop.                                                                                                                                                                    |
| `reconnect.maxDelay`     | `30000` | The wait doubles per failed attempt, up to this.                                                                                                                                                             |
| `connectTimeout`         | `10000` | An attempt the server has not accepted within this many ms fails (and is retried). Includes resolving the token getter. `0` or `Infinity` turns it off; a negative value or `NaN` falls back to the default. |
| `followBrowserNetwork`   | `false` | React to the browser's `offline` / `online` events right away. See [below](#browser-offline--online).                                                                                                        |
| `followPageVisibility`   | `true`  | Run a pending retry as soon as the tab is visible again. See [below](#returning-to-the-tab).                                                                                                                 |
| `ackDelivery`            | `true`  | Ack every live `ThreadMessage` to the server, so it counts as delivered. See [below](#delivery-acknowledgements).                                                                                            |

## Connection states

`socket.connectionState` holds the current state; `onState(state, callback)`
is called when the client enters it, with `{ previous }`.

| State          | Meaning                                                                      |
| -------------- | ---------------------------------------------------------------------------- |
| `idle`         | Created, never connected.                                                    |
| `connecting`   | A socket is being opened.                                                    |
| `connected`    | The socket is open. (`connect()` still waits for the server to accept it.)   |
| `error`        | The socket reported an error; `disconnected` usually follows.                |
| `disconnected` | No socket. A retry may be pending — check whether you called `disconnect()`. |

```ts
import { ChatsSocketConnectionStatus } from '@webitel/chat-web-sdk';

for (const state of Object.values(ChatsSocketConnectionStatus)) {
	socket.onState(state, () => {
		statusBadge.value = state;
	});
}
```

A drop reads `connected → disconnected → connecting → connected`, with
`error` before `disconnected` when the socket reports an error (a network
failure, a server that is down); a clean close by the server, or
`followBrowserNetwork` seeing the browser go offline, skips it. A failing
retry repeats `connecting → error → disconnected`.

### The connection in one object

For a status line, `getConnection()` / `onConnectionChange(callback)` give
the state with what the states alone cannot tell: whether the server has
accepted the token yet, and whether the client is reconnecting on its own.
It is a new object only when one of its fields changes, so it can back a
store (`useSyncExternalStore`, a Vue `shallowRef`).

| Field           | Meaning                                                                                      |
| --------------- | -------------------------------------------------------------------------------------------- |
| `status`        | the state above                                                                              |
| `authenticated` | the server accepted the socket (`connectedEvent`); `connected` without it is "signing in"    |
| `reconnecting`  | a retry is pending or running after a drop or a failed `connect()`; not after `disconnect()` |
| `attempt`       | attempts made for the current outage; 0 once answered                                        |
| `nextRetryAt`   | Unix ms the pending retry runs at, while one is pending                                      |

```ts
const label = ({
	status,
	authenticated,
	reconnecting,
	nextRetryAt,
}: ChatsSocketConnection) => {
	if (authenticated) return 'Online';
	if (status === 'connected') return 'Signing in…';
	if (nextRetryAt)
		return `Reconnecting in ${Math.ceil((nextRetryAt - Date.now()) / 1000)} s`;
	if (reconnecting || status === 'connecting') return 'Connecting…';
	return 'Offline';
};

socket.onConnectionChange((connection) => {
	statusLine.value = label(connection);
});
```

Getting the token itself (a login form, a captcha, a refresh) is the app's:
the client calls the `accessToken` getter while "signing in", and a getter
that throws fails the attempt.

## Reconnecting

Reconnect is **on by default**. After a drop — or a first `connect()` that
failed — the client connects again after 1s, then 2s, 4s… up to 30s, until the
server accepts it. The delay starts over once it does. It never gives up on its
own.

- **`disconnect()` is the only way to stop it.** Call it on logout, unmount, or
  when your app gives up on a failed `connect()` — otherwise the client keeps
  retrying in the background.
- **`reconnect()`** connects again right away, cancelling a pending retry. Use it
  for a "Reconnect now" button, or after you know the network is back.
- `connect()` while a socket is open or connecting replaces it. An earlier
  `connect()` / `reconnect()` still waiting for the server rejects with
  `socket connect superseded`.
- `reconnect: false` turns automatic retries off; `reconnect()` still works and
  a failed call just rejects.

```ts
retryButton.onclick = () => {
	void socket.reconnect();
};
```

## Catching up after a reconnect

While the socket was down, nothing was pushed to you. `onReconnected` fires
each time the server accepts the socket again after a drop, after a failed
first `connect()` once a retry is accepted, and after every accepted
`reconnect()`; never for an accepted `connect()`. That is the moment to
re-fetch:

```ts
socket.onReconnected(({ attempt }) => {
	// `attempt`: how many tries the outage took
	threadsList.refresh();
	for (const chat of openChats) {
		chat.loadNewestMessages();
	}
});
```

- It fires once per outage, even if the server repeats its `connectedEvent`.
- If a subscriber throws, the error is logged (`console.error`) and the other
  subscribers still run.
- Recover by hand with `reconnect()`, not `connect()`, so this still fires.

Rather than re-fetching everything, ask for what changed since the last cursor
you saw (from `Connected`, `Resync` or any event's `updatesCursor`):

```ts
socket.onReconnected(async () => {
	const { cursor, resync, threads } =
		await updatesService.fetchUpdates(savedCursor);
	if (resync) {
		threadsList.refresh();
	}
	applyChanges(threads);
	savedCursor = cursor;
});
```

See [updates](updates.md).

## Access tokens

Pass the token as a getter so a reconnect after a token refresh uses the
current one:

```ts
createSocketConfig({
	baseUrl,
	accessToken: async () => (await auth.refreshIfExpired()).token,
});
```

The getter runs on every connect attempt and counts against `connectTimeout`.
If it throws or rejects, the attempt fails with that error and is retried.

## Browser offline / online

TCP often notices a dead network only after a long delay, so a dropped Wi-Fi can
look `connected` for a while. With `followBrowserNetwork: true`:

- the browser's `offline` event drops the socket right away (a pending
  `connect()` / `reconnect()` rejects with `browser went offline`) and a retry is
  scheduled;
- `online` runs that retry immediately, with the backoff started over.

Listeners are added on `connect()` / `reconnect()` and removed on
`disconnect()`. Where there is no browser `window` (Node, SSR, workers, React
Native) the option has no effect.

## Returning to the tab

Browsers slow down timers in a hidden tab, and a retry may be waiting out its
backoff (up to `maxDelay`, 30s by default) when the user comes back. With
`followPageVisibility` (on by default), the `visibilitychange` to visible runs
a pending retry at once, with the backoff started over.

- A **connected** socket is left alone: there is no ping to check it with,
  and reconnecting a healthy socket would only cost a catch-up.
- Nothing happens while the page is hidden; the retry keeps its schedule.
- Listeners are added on `connect()` / `reconnect()` and removed on
  `disconnect()`. Without a browser `document` the option has no effect.
  `followPageVisibility: false` turns it off.

## Delivery acknowledgements

The server marks a message **delivered** to a member only when one of the
member's sockets acknowledges it. Until then the sender sees no `delivered`
status, and after a timeout the server sends the member a push notification
for it.

- **Live messages are acked for you.** After your `ThreadMessage`
  subscribers have run, the client sends the frame's ack. Pass
  `ackDelivery: false` for a client that must not confirm delivery, such as
  a supervisor watching other people's chats.
- **Fetched messages** (history, `fetchUpdates` after a reconnect) never
  came over the socket. Confirm them with `socket.ack({ threadId, seq })`:
  everything in the thread up to that `seq` counts as delivered
  (`{ eventId }` acks one live frame by its envelope id). The
  [thread timeline](timeline.md) does this for its thread after every load
  and catch-up.
- **`ackDelivery: false` stops only the live acks.** `ack()` calls,
  including the timeline's, still confirm. An observer that uses the
  timeline gives it a socket whose `ack` does nothing:
  `{ onMessage: socket.onMessage.bind(socket), onReconnected: socket.onReconnected.bind(socket), ack: () => false }`.
- `ack()` returns `false`, and sends nothing, while the socket is not
  connected and accepted by the server. Try again after the next
  `Connected`.

Delivery is not reading: mark messages read with `markRead()`
([messages](messages.md)).

```ts
const page = await thread.fetchMessageHistory({
	size: 50,
});
const newest = Math.max(...page.items.map(({ seq }) => Number(seq)));
socket.ack({
	threadId: thread.id,
	seq: newest,
});
```

## Unsubscribing

`onMessage`, `onState`, `onReconnected` and `onConnectionChange` return a function that removes
that subscriber. Call it when the part of your app that subscribed goes away;
calling it twice does nothing.

```ts
const stop = socket.onMessage(ChatsSocketMessage.Typing, showTyping);
// later
stop();
```

## Errors

`connect()` and `reconnect()` reject with an `Error`:

| Message                       | Cause                                                                                              |
| ----------------------------- | -------------------------------------------------------------------------------------------------- |
| `failed to connect to socket` | The socket reported an error (server down, network, TLS…).                                         |
| `socket disconnected`         | The socket closed before the server accepted it, or you called `disconnect()`.                     |
| `socket connect timed out`    | No `connectedEvent` within `connectTimeout`.                                                       |
| `socket connect superseded`   | Another `connect()` / `reconnect()` replaced this attempt.                                         |
| `browser went offline`        | `followBrowserNetwork` saw the browser go offline.                                                 |
| _(your getter's error)_       | The `accessToken` getter threw or rejected.                                                        |
| `Invalid URL` (`TypeError`)   | `socketConfig.baseUrl` is not a URL, or is a path with no page to resolve it against. Not retried. |

With reconnect on, a rejected call is not the end: the client keeps retrying.
Server-side errors arrive as `ChatsSocketMessage.Error` messages, as do frames
the SDK fails to parse or does not know; subscriber exceptions are logged, not
reported there. A subscriber that throws never keeps the others from running:
the SDK's own stores (timeline, previews, typing) listen on the same events.

## FAQ

**React StrictMode / double effects call `connect()` twice.**
The second call replaces the first socket; the first promise rejects with
`socket connect superseded`. Catch it, or connect outside the effect.

**Does it work in Node or SSR?**
Yes — it uses the global `WebSocket` (Node 22+ has one). `followBrowserNetwork`
does nothing there.

**How do I know a retry is pending?**
`getConnection().reconnecting` is `true`, and `nextRetryAt` says when it
runs. See [the connection in one object](#the-connection-in-one-object).

**Why does `onReconnected` not fire after my `connect()`?**
An accepted `connect()` is "start fresh". Use `reconnect()` to recover a
dropped socket by hand.
