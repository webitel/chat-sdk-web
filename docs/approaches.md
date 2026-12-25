English | [Українська](uk/approaches.md)

# Three approaches

There are three ways to build on the SDK. They differ in one thing: **who keeps
the state** of the conversation.

| Approach | You work with | Who keeps the state | Typical app |
| --- | --- | --- | --- |
| [1. The timeline](#approach-1-the-timeline) | ready stores: `createThreadTimeline`, `createThreadPreviews`, `createThreadTyping` | the SDK | a chat UI |
| [2. Classes](#approach-2-classes) | objects with methods: `thread.sendMessage()`, `message.edit()` | your app | a chat UI on your own store |
| [3. Service endpoints](#approach-3-service-endpoints) | functions that take ids: `messagesService.editMessage(id, …)` | nobody: request, response | scripts, integrations, counters |

Not sure which one is yours: [choose an approach](overview.md#choose-an-approach).
If you build a chat screen and have no reason to do otherwise, take approach 1.

- [What all three share](#what-all-three-share)
- [Approach 1: the timeline](#approach-1-the-timeline)
- [Approach 2: classes](#approach-2-classes)
- [Approach 3: service endpoints](#approach-3-service-endpoints)
- [The same task in each approach](#the-same-task-in-each-approach)
- [Which message shape](#which-message-shape)
- [Mixing approaches](#mixing-approaches)

## What all three share

The REST config is always needed. The socket is needed by approaches 1 and 2; in
approach 3, only if you react to events.

```ts
import {
	createChatsSocketClient,
	createServiceConfig,
	createSocketConfig,
} from '@webitel/chat-web-sdk';

const serviceConfig = createServiceConfig({
	baseUrl: 'https://your-host/api',
	accessToken: () => auth.token,
});

// one socket for the whole app
const socket = createChatsSocketClient({
	socketConfig: createSocketConfig({
		baseUrl: 'wss://your-host/chat/ws',
		accessToken: () => auth.token,
	}),
	serviceConfig,
});
await socket.connect();
```

The examples below use this `serviceConfig` and `socket`. Details:
[setup](setup.md#configs), [socket](socket.md#quick-start).

## Approach 1: the timeline

The SDK keeps the messages of an open thread and tells you when they change. You
render a snapshot and call actions.

**Take it when** a person reads and writes in a conversation on screen, and the
messages may live outside your own store.

**Do not take it when** the messages must live in your store or model (approach
2), or there is no conversation on screen (approach 3).

### Example: an open conversation

```ts
import {
	createAccountService,
	createThreadsService,
	createThreadTimeline,
	getMessageDelivery,
} from '@webitel/chat-web-sdk';

const { contact: self } = await createAccountService(serviceConfig).getAccount();
const thread = await createThreadsService(serviceConfig).fetchThread(threadId);

const timeline = createThreadTimeline({ thread, socket, self });
const stop = timeline.subscribe(() => {
	const snapshot = timeline.getSnapshot();
	render(snapshot.messages, (message) => getMessageDelivery(snapshot, message)); // ✓ / ✓✓
});
await timeline.load();

// actions: the snapshot updates by itself
await timeline.send({ body: 'Hello' });
await timeline.edit(messageId, 'Hello there');
await timeline.markRead();

// when the thread closes
stop();
timeline.dispose();
```

### Example: the thread list next to it

One of each for the whole app, not per thread:

```ts
import {
	createThreadPreviews,
	createThreadsService,
	createTypingTracker,
	THREAD_PREVIEW_FIELDS,
} from '@webitel/chat-web-sdk';

const threadsService = createThreadsService(serviceConfig);
const previews = createThreadPreviews({ socket, self, threadsService, counters: true });
const tracker = createTypingTracker({ socket });

const { items } = await threadsService.fetchThreads({
	size: 30,
	fields: [...THREAD_PREVIEW_FIELDS],
});
previews.seed(items);
previews.subscribe(() => renderList(previews.getSnapshot()));
```

Pass both to the open thread: `previews` to `createThreadTimeline`, so reading
there clears the row, and `tracker` to `createThreadTyping`.

### What the SDK does for you

- history and its paging;
- every socket event of the thread;
- optimistic sends, failures and retries;
- catching up after a drop;
- delivery acks for the messages it loaded.

### What you do not need

- **`fetchUpdates` and the [updates](updates.md) guide**: the timeline catches up
  by itself.

- **The update functions** (`applySocketEvent`, …): the timeline calls them.

- **`message.edit()`, `thread.sendMessage()` for the open thread**: they work,
  but the timeline does not see their response. Call the same action on the
  timeline.

You still use the thread's own methods for what is not a message: members, tags,
variables ([threads](threads.md)).

**Read next:** [timeline](timeline.md), then [threads](threads.md). A runnable
app built this way: the [Vue example](../examples/vue/README.md).

## Approach 2: classes

REST and the socket give you objects (`IThread`, `IMessage`, `IContact`; the
other guides call them **entities**). Each has methods that act on it, so you do
not pass ids around. The state is yours.

**Take it when** your app already keeps its data in a store (Pinia, Redux,
Zustand) or has its own message model, and the chat must live there too.

**Do not take it when** you only want a working chat screen: you would write by
hand what approach 1 already does.

### Example: acting on objects

```ts
import {
	ChatsSocketMessage,
	createThreadsService,
	type ISocketMessage,
} from '@webitel/chat-web-sdk';

const thread = await createThreadsService(serviceConfig).fetchThread(threadId);

await thread.sendMessage({ body: 'Hello' });
await thread.addTag('vip');

const { items } = await thread.fetchMessageHistory({ size: 50 });
await items[0].react('👍');

socket.onMessage(ChatsSocketMessage.ThreadMessage, (data) => {
	const message = data as ISocketMessage; // has methods too
	if (message.threadId === thread.id) void message.markRead();
});
```

A method sends the request and returns the response. It **does not change the
object**: after `message.edit('new')`, `message.body` is still the old text.
Update your state from the response or from the socket event.

### Example: an open conversation in your store

Do not write the merging rules yourself: the SDK exports them as pure **update
functions**, state in, new state out. The timeline is built from the same ones.

```ts
import {
	applyActionResult,
	applyHistoryPage,
	applyReadStates,
	applySocketEvent,
	applyUpdates,
	ChatsSocketMessage,
	createThreadsService,
	createTimelineState,
	createUpdatesService,
	type IMessage,
	type ThreadTimelineState,
	TimelineAction,
	type TimelineSocketEvent,
	toChatMessage,
} from '@webitel/chat-web-sdk';

const thread = await createThreadsService(serviceConfig).fetchThread(threadId);
const updatesService = createUpdatesService(serviceConfig);

// your store: here a variable, in your app a Pinia / Redux / Zustand state
let state = applyReadStates(createTimelineState(thread.id), thread.readStates ?? []);
let cursor: string | undefined;
const commit = (next: ThreadTimelineState) => {
	state = next;
	render(state.messages);
};

// 1. live events
const events = [
	ChatsSocketMessage.ThreadMessage,
	ChatsSocketMessage.MessageEdited,
	ChatsSocketMessage.MessageDeleted,
	ChatsSocketMessage.MessageReaction,
	ChatsSocketMessage.MessageStatus,
	ChatsSocketMessage.InteractiveCallback,
] as const;
const stops = events.map((name) =>
	socket.onMessage(name, (payload) => {
		cursor = (payload as { updatesCursor?: string }).updatesCursor ?? cursor;
		commit(applySocketEvent(state, { name, payload } as TimelineSocketEvent));
	}),
);

// 2. history
const loadNewest = async () => {
	const shownWhenRequested = state.messages;
	const page = await thread.fetchMessageHistory({ size: 50 });
	cursor = page.updatesCursor ?? cursor;
	const messages = page.items.map((item) => toChatMessage(item, { threadId: thread.id }));
	commit(
		applyHistoryPage(state, messages, {
			replace: true,
			hasOlder: Boolean(page.nextCursor?.id),
			shownWhenRequested,
		}),
	);
};

// 3. what the socket missed
const catchUp = async () => {
	const updates = await updatesService.fetchUpdates(cursor);
	cursor = updates.cursor ?? cursor;
	if (updates.resync) return loadNewest();
	commit(updates.threads.reduce(applyUpdates, state));
};
stops.push(socket.onReconnected(() => void catchUp()));

// 4. your own actions, from their response
const edit = async (message: IMessage, body: string) => {
	const response = await message.edit(body);
	commit(
		applyActionResult(state, {
			action: TimelineAction.Edit,
			messageId: message.id,
			body,
			response,
		}),
	);
};

await loadNewest();

// when the thread closes
for (const stop of stops) stop();
```

### What you write yourself

- **Loading and paging**: `fetchMessageHistory` and when to call it.

- **Catching up**: keep the cursor and call `fetchUpdates` ([updates](updates.md)),
  also on the socket's `Resync`.

- **Optimistic sends**: show the message yourself and match it by `sendId`.
  Without that, it appears when the socket's `ThreadMessage` arrives, for the
  sender too.

- **Delivery acks** for fetched messages: `socket.ack({ threadId, seq })`
  ([socket](socket.md#delivery-acknowledgements)). Live ones the socket acks.

- **Error handling**: the example leaves it out.

### What you do not need

- **`createThreadTimeline`**: it would keep a second copy of your state.

`createThreadPreviews` and `createTypingTracker` are still fine for the thread
list, if it does not have to live in your store.

**Read next:** [entities and services](setup.md#entities-and-services),
[messages](messages.md), [the update functions](timeline.md#your-own-store-the-update-functions),
[updates](updates.md).

## Approach 3: service endpoints

Each service method is one request to the gateway: ids in, a response out.
Nothing is kept between calls.

**Take it when** there is no live conversation on screen: a script, a Node
integration, an admin tool, a "send a message" button on another page, an unread
badge, a search or an audit.

**Do not take it when** messages must update live: you would end up building
approach 2.

### Example: one-off actions by id

```ts
import { createMessagesService, createThreadsService } from '@webitel/chat-web-sdk';

const threadsService = createThreadsService(serviceConfig);
const messagesService = createMessagesService(serviceConfig);

await messagesService.sendTextMessage({ to: { threadId }, body: 'Your order is ready' });
await messagesService.editMessage(messageId, { body: 'Your order is on its way' });
await messagesService.setReaction(messageId, { emoji: '👍' });
await threadsService.addTag(threadId, 'vip');

const { items } = await messagesService.fetchMessageHistory(threadId, { size: 50 });
const found = await messagesService.searchMessages({ q: 'invoice' });
```

### Example: an unread badge

The socket only says that something changed; the numbers come from the service:

```ts
import { ChatsSocketMessage, createThreadsService } from '@webitel/chat-web-sdk';

const threadsService = createThreadsService(serviceConfig);
const refresh = async () => {
	const { unreadChats } = await threadsService.fetchUnreadSummary();
	renderBadge(unreadChats);
};

await refresh();
socket.onMessage(ChatsSocketMessage.ThreadMessage, () => void refresh());
socket.onMessage(ChatsSocketMessage.MessageStatus, () => void refresh());
socket.onReconnected(() => void refresh());
```

In a busy account, debounce `refresh`.

### What you do not need

- the timeline, the previews, the typing stores and the update functions;

- `fetchUpdates`: ask for the current data again instead;

- the socket, unless you react to events. In Node it needs version 22+.

Services return the same objects as in approach 2, so
`items[0].edit('…')` works here too. Use a service method when all you have is an
id.

**Read next:** [setup](setup.md), then the "Service method" columns in
[threads](threads.md) and [messages](messages.md).

## The same task in each approach

| Task | 1. Timeline | 2. Classes | 3. Service endpoints |
| --- | --- | --- | --- |
| Show messages | `timeline.load()`, `getSnapshot().messages` | `thread.fetchMessageHistory()` + `applyHistoryPage` | `messagesService.fetchMessageHistory(threadId)` |
| Older messages | `timeline.loadOlder()` | the same, with `cursorId` | the same, with `cursorId` |
| Live updates | by itself | socket events + `applySocketEvent` | — |
| Send text | `timeline.send({ body })` | `thread.sendMessage({ body })` | `messagesService.sendTextMessage({ to, body })` |
| Edit | `timeline.edit(id, body)` | `message.edit(body)` | `messagesService.editMessage(id, { body })` |
| Delete | `timeline.delete(id)` | `message.delete()` | `messagesService.deleteMessages(ids)` |
| React | `timeline.react(id, emoji)` | `message.react(emoji)` | `messagesService.setReaction(id, { emoji })` |
| Mark read | `timeline.markRead()`: up to the newest message, not sent twice | `thread.markRead({ upToSeq })` or `message.markRead()` | `messagesService.markRead(threadId, { upToSeq })` |
| Retry a failed send | `timeline.retry(id)` | `thread.sendMessage({ …, retryOf })`, or without `retryOf` when the server never got the message | the same, with `messagesService.sendTextMessage` |
| Typing | `createThreadTyping`: throttles `notifyTyping()` for you | `thread.sendTyping()`: throttle it to about once per 4 seconds | `messagesService.sendTyping(threadId)` |
| Catch up after a drop | by itself | `fetchUpdates` + `applyUpdates` | request the data again |
| Thread list | `createThreadPreviews` | `fetchThreads` + socket events | `threadsService.fetchThreads()` |
| Members, tags, variables | `thread.addTag(…)`: as in approach 2 | `thread.addTag(…)` | `threadsService.addTag(threadId, …)` |

An action goes to the same endpoint in every column; only what happens around
the request differs. The read position only moves forward, whichever call you
use.

Typing is a store of its own, not a part of the timeline:
[why](timeline.md#why-typing-is-not-part-of-the-timeline).

## Which message shape

| Shape | Comes from | Has methods | Times and `seq` | Approach |
| --- | --- | --- | --- | --- |
| `ChatMessage` | the timeline, `toChatMessage` | no, plain data | numbers | 1; 2 for what you store and render |
| `IMessage` | history, search, `fetchUpdates` | yes | strings (REST int64) | 2, 3 |
| `ISocketMessage` | `ThreadMessage` events | yes | numbers | 2 |

If you keep messages from both history and the socket in one list, convert them
to `ChatMessage` first.

## Mixing approaches

The approaches are layers of one SDK and share the config and the socket, so an
app may use more than one. The rule: **one owner of the state per thread on
screen**.

Fine:

- the timeline for the open thread, and service endpoints for search or an unread
  badge elsewhere;

- the timeline for messages, and the thread's own methods for tags and members;

- your store for the open thread, and `createThreadPreviews` for the list.

Avoid:

- a timeline and your own copy of the same messages: they drift apart;

- `message.edit()` or `messagesService.editMessage()` on a thread shown by a
  timeline: the screen changes only if the server echoes the event. Use
  `timeline.edit()`.
