English | [Українська](uk/overview.md)

# Overview: what to use when

The SDK has several tools that overlap on purpose: a low-level way to do
something, and a higher-level one that does more for you. This guide shows
how they fit together and which to pick for your app. The other guides
cover each tool in depth.

- [The layers](#the-layers)
- [Pick by what you are building](#pick-by-what-you-are-building)
- [Tools that overlap](#tools-that-overlap)
- [What the SDK leaves to you](#what-the-sdk-leaves-to-you)

## The layers

From the wire up; each layer uses the ones below it.

| Layer             | Tools                                                                                                                                                                                                                                                                                                    | Gives you                                                                                                                                                | Guide                                                                                   |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| **Connection**    | `createServiceConfig`, `createSocketConfig`                                                                                                                                                                                                                                                              | where the gateway is, how to authenticate                                                                                                                | [setup](setup.md#configs)                                                               |
| **REST**          | services (`createThreadsService`, `createMessagesService`, `createContactsService`, `createAccountService`) and the entities they return (`IThread`, `IMessage`, `IContact`, …)                                                                                                                          | one request per call; the response, nothing kept                                                                                                         | [setup](setup.md#entities-and-services), [threads](threads.md), [messages](messages.md) |
| **Live events**   | `createChatsSocketClient`                                                                                                                                                                                                                                                                                | typed events, reconnect, connection state                                                                                                                | [socket](socket.md)                                                                     |
| **Catch-up**      | `createUpdatesService().fetchUpdates`                                                                                                                                                                                                                                                                    | what the socket missed, since a cursor                                                                                                                   | [updates](updates.md)                                                                   |
| **Message state** | `toChatMessage`, `createTimelineState`, `applyHistoryPage`, `applySocketEvent`, `applyUpdates`, `applyActionResult`, `applyReadStates`; `getMessageDelivery`, `getMessageAuthor`, `toMemberChange`, `toMessageOwner`, `toReadStates`; opt-in workspace rules `isContactCentreMember`, `isInternalThread` | one message shape, pure functions that apply every change to a thread's messages, and what to show for a message (✓ / ✓✓, whose it is, "Ann joined")     | [timeline](timeline.md#your-own-store-the-update-functions)                             |
| **Ready stores**  | `createThreadTimeline`, `createThreadTyping`, `createTypingTracker`, `createThreadPreviews`                                                                                                                                                                                                              | one thread's messages and who is typing, kept current from all of the above; typing and each thread's newest message and unread count across all threads | [timeline](timeline.md)                                                                 |

The lower you stay, the more you decide and the more you write. The higher
you go, the more the SDK decides: ordering, merging, optimistic sends,
catch-up after a drop.

## Pick by what you are building

### A chat UI: thread list and an open conversation

The common case: an operator workspace or a customer chat.

- **Socket**: one `createChatsSocketClient` for the app, connected after
  login, `disconnect()` on logout.
- **Thread list**: `threadsService.fetchThreads()` (with `tags` /
  `excludeTags` for tabs such as Snoozed), each page given to one
  `createThreadPreviews({ socket, self, threadsService, counters: true })`:
  it keeps every row's newest message and unread count, their order
  (newest message first) and the tab counters. Which threads a tab lists
  stays yours.
  "Typing…" on the rows comes from one `createTypingTracker({ socket })`.
- **Open conversation**: `createThreadTimeline({ thread, socket, self, previews })`
  for the messages (`self`, the account's contact, tells which are the
  caller's; ✓ / ✓✓ from `getMessageDelivery`) and
  `createThreadTyping({ thread, tracker })` for "…is typing". One of each per
  open thread; `dispose()` when it closes.
- **Actions on a message** (send, reply, retry, edit, delete, react, answer
  a button, mark read): call them on the timeline, so the screen updates
  from the response.

The [Vue example](../examples/vue/README.md) is built this way.

### Your app already has a store (Pinia, Redux, Zustand…)

Keep messages in your store and use the **update functions** as its
reducers: `applySocketEvent` from socket handlers, `applyHistoryPage` after
`fetchMessageHistory`, `applyActionResult` after your own edit / delete /
react, `applyUpdates` after `fetchUpdates`. You get the same rules the
timeline uses (edit versions, tombstones, read positions, optimistic sends)
without its lifecycle. You own loading, paging and catch-up.

Start a thread's state with `createTimelineState(threadId)` and
`applyReadStates(state, thread.readStates ?? [])`. Use
`toChatMessage(message, { threadId })` to turn `IMessage` and
`ISocketMessage` into the `ChatMessage` these functions take.

### A notification badge or a counter, no conversation view

- `fetchUnreadSummary()` or `fetchCounters()` on start and after
  `onReconnected`.
- `ThreadMessage` on the socket to bump it live.

No timeline: there is no thread on screen.

### Scripts, bots, back-office tools, Node

**Services only.** Every action is one call: create a thread, send, add a
member, set variables, read history, search messages. Add the socket only
if the tool must react to events; it runs in Node 22+, which has a global
`WebSocket`.

### Reading history, search, audit

- `thread.fetchMessageHistory()` with cursors to page.
- `messagesService.searchMessages()` across threads, then open a hit in
  context with `cursorAround`.
- `message.fetchRevisions()` for the edit history.
- `threadsService.searchLeft()` / `findLeftThread()` for threads the caller
  has left: read-only, with their history.

## Tools that overlap

### Entity method or service method

Same request, two entry points. `thread.addTag('vip')` and
`threadsService.addTag(threadId, 'vip')` send the same thing.

- Use the **entity method** when you have the object (from a list, an event,
  history).
- Use the **service method** when you have only an id, for example from a
  route parameter or a stored setting.

Neither changes the object you hold: update your state from the response
or the socket, or let the timeline do it.

### Which message shape

| Shape            | Comes from                      | Has methods    | Times and `seq`      | Use it for                                             |
| ---------------- | ------------------------------- | -------------- | -------------------- | ------------------------------------------------------ |
| `IMessage`       | history, search, `fetchUpdates` | yes            | strings (REST int64) | acting on one message from REST                        |
| `ISocketMessage` | `ThreadMessage` events          | yes            | numbers              | acting on a message as it arrives                      |
| `ChatMessage`    | `toChatMessage`, the timeline   | no, plain data | numbers              | rendering and storing; the same shape from either wire |

If you keep messages from both history and the socket in one list, convert
them to `ChatMessage` first.

### Timeline, update functions, or neither

|                                       | `createThreadTimeline`    | update functions                                                   | entities and services only              |
| ------------------------------------- | ------------------------- | ------------------------------------------------------------------ | --------------------------------------- |
| Messages kept current from the socket | yes                       | you call them from your handlers                                   | you write it                            |
| History paging                        | `load()` / `loadOlder()`  | you fetch, they merge                                              | you fetch and merge                     |
| Optimistic send with `sendId`         | yes                       | `applyActionResult` `send` / `sent` / `sendFailed` / `sendAborted` | you write it                            |
| Catch-up after a drop                 | by itself                 | `applyUpdates` with your `fetchUpdates`                            | you write it                            |
| Where state lives                     | inside the timeline       | your store                                                         | yours                                   |
| Best for                              | one open thread on screen | apps with a central store                                          | scripts, one-off actions, custom models |

### Catching up after the socket was down

1. **The timeline** does it by itself for its thread.
2. **`fetchUpdates(cursor)`** returns what changed across all threads since
   your last cursor; use it for the thread list or your own store.
3. **Re-fetch** (`fetchThreads`, the newest history page) on
   `onReconnected`: simplest, more traffic. Also the answer when
   `fetchUpdates` says `resync`.

### Marking read

- `timeline.markRead()`: up to the newest message on screen, sent once per
  newest message. Use it in a chat view.
- `thread.markRead({ upToSeq })` or `{ id }`: when you track what is on
  screen yourself.
- `message.markRead()`: from a single message you have, e.g. in a socket
  handler.

All three send the same request; the read position only moves forward.

### Typing

- `createTypingTracker`: who is typing in **every** thread, from one socket
  subscription. One per app; use it for "typing…" in the thread list.
- `createThreadTyping`: who is typing in one thread, and a `notifyTyping()`
  you can call on every keystroke; it throttles the sends. Pass it the
  app's `tracker` to read from it.
- `thread.sendTyping()`: one request. Throttle it yourself to about once per
  4 seconds.

Typing is kept apart from the timeline on purpose: it changes several times
a second, and the message list should not re-render with it
([timeline](timeline.md#why-typing-is-not-part-of-the-timeline)).

## What the SDK leaves to you

- **Authentication.** You pass a token or a getter; refreshing it is your
  app's job.
- **The thread list.** Fetching, each row's data and the order
  (`createThreadPreviews`) are here; which threads a tab shows, and paging,
  are yours.
- **Rendering.** `ChatMessage` is data. Markup, grouping by day, "edited"
  labels and avatars are your UI's.
- **Persistence.** Nothing is cached between page loads; keep the
  `updatesCursor` yourself if you want to catch up across reloads.
