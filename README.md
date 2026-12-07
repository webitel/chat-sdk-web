# `@webitel/chat-web-sdk`

> **Beta:** This SDK is in beta. APIs and behavior may change between releases; pin versions in production and review the changelog when upgrading.

Webitel chats in the browser: the IM gateway's REST API as typed services and
entities, its WebSocket as typed events with automatic reconnect, and a
ready-made store that keeps a thread's messages up to date.

## Install

```bash
npm install @webitel/chat-web-sdk
```

ESM only. Runs in browsers and in Node 22+ (it uses the global `WebSocket`).

## Quick start

```ts
import {
	ChatsSocketMessage,
	createChatsSocketClient,
	createServiceConfig,
	createSocketConfig,
	createThreadsService,
	createThreadTimeline,
	ThreadTag,
} from '@webitel/chat-web-sdk';

// 1. configs: one for REST, one for the socket
const serviceConfig = createServiceConfig({
	baseUrl: 'https://your-host/api',
	accessToken: () => auth.token, // a getter picks up refreshed tokens
});
const socket = createChatsSocketClient({
	socketConfig: createSocketConfig({
		baseUrl: 'wss://your-host/chat/ws',
		accessToken: () => auth.token,
	}),
	serviceConfig,
});

// 2. live events; it reconnects by itself until disconnect()
socket.onMessage(ChatsSocketMessage.ThreadCreated, (thread) => {
	/* add it to the list */
});
await socket.connect();

// 3. REST: services return entities with their own methods
const threadsService = createThreadsService(serviceConfig);
const { items: threads } = await threadsService.fetchThreads({
	excludeTags: [ThreadTag.Snoozed],
});

// 4. an open thread's messages, kept current from history, events and your actions
const timeline = createThreadTimeline({ thread: threads[0], socket });
timeline.subscribe(() => render(timeline.getSnapshot().messages));
await timeline.load();
await timeline.send({ body: 'Hello' });

// when done
timeline.dispose();
await socket.disconnect();
```

## Guides

| Guide | Covers |
| --- | --- |
| [Overview: what to use when](https://github.com/webitel/chat-sdk-web/blob/main/docs/overview.md) | **start here**: how the parts fit, which to pick for a chat UI, your own store, a badge, scripts; tools that overlap compared |
| [Setup and conventions](https://github.com/webitel/chat-sdk-web/blob/main/docs/setup.md) | configs and tokens, entities vs services, data shapes, paging, errors, account and contacts, [data from the chat](https://github.com/webitel/chat-sdk-web/blob/main/docs/setup.md#data-from-the-chat): text rendering, URLs, ids, tokens |
| [Socket](https://github.com/webitel/chat-sdk-web/blob/main/docs/socket.md) | events, reconnecting, connection states, catching up, tokens, offline / online, errors |
| [Thread timeline](https://github.com/webitel/chat-sdk-web/blob/main/docs/timeline.md) | `createThreadTimeline`, `createThreadTyping`, use in React / Vue, the pure update functions for your own store |
| [Threads](https://github.com/webitel/chat-sdk-web/blob/main/docs/threads.md) | listing, members and transfer, variables, left threads, tags and snooze, counters, bot handover, previews and permissions |
| [Messages](https://github.com/webitel/chat-sdk-web/blob/main/docs/messages.md) | sending text and files, history paging, edit / delete / react / read, typing, other message kinds, forwarding, search |
| [Updates](https://github.com/webitel/chat-sdk-web/blob/main/docs/updates.md) | catching up on what the socket missed with `fetchUpdates` |

Design decisions are recorded in [docs/adr](https://github.com/webitel/chat-sdk-web/tree/main/docs/adr).
A runnable Vue app is in [examples/vue](https://github.com/webitel/chat-sdk-web/tree/main/examples/vue).
Changes per release: [CHANGELOG.md](https://github.com/webitel/chat-sdk-web/blob/main/CHANGELOG.md).
Everything the package exports: [src/index.ts](https://github.com/webitel/chat-sdk-web/blob/main/src/index.ts).
