English | [Українська](uk/timeline.md)

# Thread timeline

A thread's messages, kept up to date by the SDK: history, every socket event
for the thread, the caller's own actions, and catching up after missed events.
Why it is built this way: [ADR 6](adr/0006-message-snapshots-and-thread-timeline.md).

There are three ways to use it, from most to least done for you:

1. **`createThreadTimeline`**: a ready store for one open thread.
2. **The update functions** (`applySocketEvent`, …) inside your own store
   (Pinia, Redux, Zustand).
3. **Entities and services only** (`IMessage`, `createMessagesService`, …), with
   your own state. Their methods return the response and never change the
   object they were called on.

## `createThreadTimeline`

```ts
import { createThreadTimeline } from '@webitel/chat-web-sdk';

const timeline = createThreadTimeline({
	thread,
	socket,
});
const stop = timeline.subscribe(() => render(timeline.getSnapshot()));
await timeline.load();

// when the thread closes
stop();
timeline.dispose();
```

`thread` is an `IThread`; `socket` is the client from
`createChatsSocketClient`. The timeline does not connect the socket.

### Snapshot

`getSnapshot()` returns the same object until something changes, then a new
one: safe for `===` checks and memoised rendering.

| Field               |                                                                                                                                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `threadId`          | the thread this state follows                                                                                                                                                                           |
| `messages`          | `ChatMessage[]`, oldest first by `seq`; messages without a `seq` yet (sending, just sent) come last; one that failed without a `seq` stays where it failed (`failedAfterSeq`), newer messages below it  |
| `readStates`        | members' `readUpToSeq` / `deliveredUpToSeq`, by member id: from the thread's `readStates` at once, then moved forward by `MessageStatus` and catch-up. A member's read position counts as delivered too |
| `hasOlder`          | there may be history before the first message                                                                                                                                                           |
| `loading` / `error` | a history page is loading / the last load failed                                                                                                                                                        |
| `selfMemberId`      | the caller's member id, when the `self` option matched a member                                                                                                                                         |

A `ChatMessage` is plain read-only data, the same shape whether it came from
history or the socket: `createdAt`, `editedAt` and `seq` are numbers (Unix
ms), `type` is `text` / `image` / … , `sender` is `{ id, contact, role }`.

- `editedAt` is set only on a message that was edited: show "edited" when
  it is there. (REST history sends a last-update time on every message; the
  SDK keeps it only when the message's revisions include an edit.)
- `replyTo` is a snapshot of the quoted message: `body`, `type`,
  `createdAt`, the file's `attachmentName`, and `sender` with
  `contact.name` for "replying to Ann".
- `interactive`: an interactive message's buttons, typed
  (`ChatMessageInteractive`): `markup.rows[].buttons[]` with `id`, `label`,
  `callback.data` (`url`, `request` for other kinds), or a `listReply`.
- `images[].url` / `documents[].url`: where the file loads from. While this
  client sends a file (`sending`, `failed`, or `sent` before the server's
  copy), it is a `blob:` object URL of the file itself, so a UI can show the
  upload: treat `blob:` as a safe URL. None where the runtime cannot make
  one (no `URL.createObjectURL`, or it throws): the send goes on without it. The timeline revokes it once the
  server's copy replaces the files (a sent image comes back as
  `documents[]`, [ADR 5](adr/0005-images-sent-as-documents.md)), the
  message is discarded, aborted or deleted (do not show a tombstone's
  files), or on `dispose()`
  ([ADR 13](adr/0013-pending-attachments-carry-object-urls.md)). Tell a
  failed message by `status`, not by its URL.
- `interactiveAnswer`: the button pressed on an interactive message,
  `{ buttonCode, callbackData?, reactedAt?, reactedBy? }`, from history and
  live, so a reload still shows the answer.

It also carries what the timeline maintains:

- `reactions`: the bar, `{ emoji, count, reactedByMe, reactorIds? }`;
- `deleted` / `deletedAt`: a tombstone. Hide it or show "deleted". A
  tombstone is never `failed` and has no `failure`. A failed message
  replaced by its retry is removed instead;
- `status`: `sending` until the server confirms a message this client
  sent; `sent` once confirmed but before the server's copy (with its `seq`)
  arrives, then none; `failed` when the send was rejected (its `id` is still
  the `sendId`: the server never got it) or the server could not deliver the
  message to a member (it has the server's `id`). Both can be retried. A
  send aborted by its `signal` is removed instead of `failed`;
- `failure`: why a `failed` message failed, `{ code, message? }`, set only
  with `status: 'failed'` and gone with it (a history or catch-up copy
  without failures, a confirmed send, a retry, a discard). The socket's copy
  of a message carries no failures, so it keeps a failure the server
  reported; a history copy that reports one wins over an edit shown. Pick the UI text by `code`;
  `message` is the channel's or server's raw text, for logs and tooltips
  only. A code the SDK does not know reads as `send_failed`
  ([ADR 12](adr/0012-message-failure-codes.md)). Compare with the
  `ChatMessageFailureCode` enum, whose values are the backend's codes:

  | `ChatMessageFailureCode` | `code`                  | When                                                                                                                                                |
  | ------------------------ | ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `FileTooLarge`           | `file_too_large`        | an attachment exceeds the size limit (also a send rejected with HTTP 413 or `api.file_too_large`)                                                   |
  | `FileUnavailable`        | `file_unavailable`      | the channel could not fetch or read an attachment                                                                                                   |
  | `UnsupportedMedia`       | `unsupported_media`     | the channel does not accept this content or file type                                                                                               |
  | `RecipientUnavailable`   | `recipient_unavailable` | the recipient blocked the bot, left, or is unreachable                                                                                              |
  | `ChannelUnavailable`     | `channel_unavailable`   | the channel could not be reached                                                                                                                    |
  | `SendFailed`             | `send_failed`           | any other rejection, an unknown code, a send the server refused (422 `api.file_rejected`, with its text in `message`), or one that never reached it |

  ```ts
  if (message.failure?.code === ChatMessageFailureCode.FileTooLarge) { … }
  ```

  History takes the first member's reason (`failures[0].error`); live, the
  newest `MessageStatus` `failed` event's `error` replaces it.

### Delivery and read status

Pass the caller as `self` (the account's contact fits) and ask
`getMessageDelivery` about any message:

```ts
import {
	createAccountService,
	createThreadTimeline,
	getMessageDelivery,
} from '@webitel/chat-web-sdk';

const { contact } = await createAccountService(serviceConfig).getAccount();
const timeline = createThreadTimeline({
	thread,
	socket,
	self: contact,
});

const { mine, status, readBy } = getMessageDelivery(
	timeline.getSnapshot(),
	message,
);
// mine: show ✓ for 'sent' / 'delivered', ✓✓ for 'read'; in a group, readBy.length
```

- `mine`: the caller's member sent it, or this client is sending it
  (without a `self` that matches a member, only the latter).
- `status`: the message's own `sending` / `failed` (rejected, or not
  delivered to a member) when it has one, else `sent`, `delivered` once
  another member received it, `read` once another member read it. The
  sender and the caller are left out, so "read" always means someone else.
- `readBy` / `deliveredTo`: those members' ids, for "read by 2 of 3". A
  member who read the message is in `deliveredTo` too, even when their
  delivered position lags behind.

It reads `readStates`, which the timeline keeps from the thread's read states,
`MessageStatus` and catch-up; it works on your own store's state too, with
the caller's member id as `selfMemberId`. Why it is a function and not a
field of the message: [ADR 8](adr/0008-delivery-status-derived-not-stored.md).

### Can it be retried

`canRetryMessage(message)` is `true` exactly when `timeline.retry` accepts
the message: it is `failed`, and of a type the timeline sends (`text`,
`image`, `document`, `location`, `contact`; not `interactive`, `system` or
`unknown`). A deleted message is never `failed`. The type list is the one
`retry` maps, so the two cannot disagree.

It says nothing about whose message it is: the server can fail any member's
message, and `retry` does not check the owner. Offer Retry on the caller's
own messages by combining it with `getMessageDelivery`:

```ts
const showRetry =
	canRetryMessage(message) &&
	getMessageDelivery(timeline.getSnapshot(), message).mine;
```

### Who wrote a message

`getMessageAuthor` sorts bubbles by who they are from, with the same
snapshot:

```ts
import { getMessageAuthor } from '@webitel/chat-web-sdk';

getMessageAuthor(timeline.getSnapshot(), message); // 'system' | 'self' | 'bot' | 'member'
```

Without a timeline, pass `{ selfMemberId }` or `{ self }` (the caller's
contact): the caller is matched by member id, or by contact when the
thread's members are not known. `getMessageDelivery` and the thread previews
tell the caller's messages apart by the same rule.

| Author   | When                                                                                                 |
| -------- | ---------------------------------------------------------------------------------------------------- |
| `system` | `type` is `system`: the server wrote it (joined, left, handed over); render it with `toMemberChange` |
| `self`   | the caller's member sent it, or this client is sending it                                            |
| `bot`    | another member whose contact `isBot`                                                                 |
| `member` | anyone else                                                                                          |

The names are neutral on purpose: in a site widget `self` is the client and
`member` the operator, in an operator's workspace the other way round. The
member's `role` and contact are on `message.sender` for finer labels.

A member id is per membership: a member removed and added again gets a new
one, while your state may still hold the old. `toMessageOwner` takes the
caller's contact (`sub` + `iss`) from the thread's members, so messages from
the new membership still read as `self`:

```ts
import {
	getMessageAuthor,
	getMessageDelivery,
	toMessageOwner,
} from '@webitel/chat-web-sdk';

const owner = toMessageOwner({
	selfMemberId,
	members: thread.members,
});
getMessageAuthor(owner, message);
getMessageDelivery(
	{
		...owner,
		readStates,
	},
	message,
);
```

`''` is no member id; a member without a `sub` adds no contact.

### Contact-centre rules (opt-in)

An operator's workspace splits a thread into the contact centre (operators,
bots) and its clients. That split is Webitel's, not the IM protocol's, so
nothing above uses it; these functions are for an app that wants it. Why
they are in the SDK: [ADR 11](adr/0011-workspace-rules-opt-in.md).

| Function                                                               | Answer                                                                                                                            |
| ---------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `isContactCentreMember(member)`                                        | `contact.type` is `CONTACT_CENTRE_CONTACT_TYPE` (`'webitel'`) or `contact.isBot`; anyone else, and an unknown member, is a client |
| `isInternalThread(members)`                                            | at least one member, and every one contact-centre: a chat between colleagues. No members (or not known) is not internal           |
| `getMessageDelivery(state, message, { rule: 'every-client', thread })` | `status` over the clients only, below                                                                                             |

`CONTACT_CENTRE_CONTACT_TYPE` is the value the workspace's earlier chat used
for a Webitel user; the backend has not confirmed it for the IM services
(WS-218).

With `rule: 'every-client'`, `getMessageDelivery` counts only clients,
the sender and the caller left out. `thread` tells them apart: its
`members`, and the `member` its `readStates` carry for members who left. A
client without a read position has not received the message. A member
with a position that `thread` does not know (joined after it was fetched)
counts as a client: it may be one. Fetch the thread again on `MemberAdded`
to tell.

| `status`             | When                                                          |
| -------------------- | ------------------------------------------------------------- |
| `sending` / `failed` | the message's own, as with the default rule                   |
| `read`               | every client read it                                          |
| `delivered`          | every client received or read it                              |
| `sent`               | otherwise, or no client is known, or the message has no `seq` |

`readBy` and `deliveredTo` are the same lists as with the default rule.

```ts
const owner = toMessageOwner({
	selfMemberId,
	members: thread.members,
});
const { status } = getMessageDelivery(
	{
		...owner,
		readStates: snapshot.readStates,
	},
	message,
	{
		rule: 'every-client',
		thread,
	},
);
```

### Actions

| Method                                                 | What happens                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `load()`                                               | the newest page, replacing what is shown (unsent messages stay)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `loadOlder()`                                          | the page before the oldest message; nothing when `hasOlder` is false                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `send(params, upload?)`                                | shown at once as `sending`, swapped for the server's message by `sendId`, or marked `failed`: by the time the promise rejects, the message is on screen as `failed`, so a UI may clear its draft. `replyToMessageId` makes it a reply, shown quoting the message on screen. `upload` (`{ onProgress?, onUploaded?, signal? }`) reports the files' progress and storage ids and aborts them; an aborted send is removed, not `failed` ([messages](messages.md#sending)). Once the files are uploaded, the message's `images[].id` / `documents[].id` are their storage ids                     |
| `sendLocation(params)` / `sendContact(params)`         | a location or a contact card, shown at once like `send`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `retry(id)`                                            | sends a `failed` message again. One the server never got goes out as it was, files included; one it could not deliver goes out with `retryOf`, files by reference (the storage ids from the server's copy, or those its own upload got when the copy never came), and the server then replaces the old one (`replacedBy`); until then the old one stays, so an attempt that fails is removed and the old one stays `failed`, one copy. Rejects for a message that is not `failed`, or of a kind the timeline does not send (interactive, system): `canRetryMessage(message)` tells beforehand |
| `discardUnsent(id)`                                    | removes a message the server never got (`sending` / `failed`, still under its `sendId`); one on the server stays: retry it                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `edit(id, body)` / `delete(id)` / `react(id, emoji)`   | through the API; the result shows from the response, even if the socket never echoes the caller's own action. `react(id, '')` clears. `delete` is best-effort: a message the server skipped (not in `deletedIds`) stays, and the promise still resolves                                                                                                                                                                                                                                                                                                                                       |
| `answerInteractive(id, { buttonCode, callbackData? })` | presses a button of an interactive message; shown as its `interactiveAnswer`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `markRead()`                                           | reads the thread up to its newest message. Sends nothing when the caller's read position already has it (the thread's `readStates`, with `self`, or what this timeline sent, even if that request failed), so it is safe to call on every render or focus. A failed read is not sent again: the next newer message is                                                                                                                                                                                                                                                                         |
| `catchUp(cursor?)`                                     | `fetchUpdates` from the last cursor seen, merged in; a full reload when the server says `resync`, when there is no cursor yet, or when `fetchUpdates` fails. Runs by itself on `Resync` and after the socket reconnects                                                                                                                                                                                                                                                                                                                                                                       |
| `dispose()`                                            | stops listening to the socket; later events change nothing. Revokes the object URLs of files still shown from this client's sends                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

After each load and catch-up the timeline acks the newest message as
delivered (`socket.ack`), and again on `Connected` if the socket had not
been accepted yet; live messages the socket acks itself
([socket](socket.md#delivery-acknowledgements)). It acks whatever the
socket's `ackDelivery`: an observer gives the timeline a socket whose `ack`
does nothing.

The timeline takes its catch-up cursor from history and from every event's
`updatesCursor`. It takes `Connected`'s cursor only when it has none yet:
after a drop, `Connected` arrives before `onReconnected`, and its cursor would
skip exactly what was missed.

## System messages

Joins, leaves and transfers are messages too: im-thread-service writes a
`system` message for each, stored in history and sent live as
`ThreadMessage`, so the timeline already has them in order. Their `type` is
`system` (`toChatMessage` makes it so for any message with a `system` part
whose own `type` is missing or unknown), and `system.type` says which change:

| `ChatSystemMessageType` | `system.type`    |
| ----------------------- | ---------------- |
| `MemberAdded`           | `member_added`   |
| `MemberRemoved`         | `member_removed` |
| `Transferred`           | `transferred`    |

The metadata names members by id only. `toMemberChange(message, { members })`
reads it as `{ type, member, from? }` and gives each member its `contact`
(for an avatar) and `name` (contact name, else username) from the thread's
`members`:

```ts
import { ChatSystemMessageType, toMemberChange } from '@webitel/chat-web-sdk';

const change = toMemberChange(message, {
	members: thread.members,
});

if (change?.type === ChatSystemMessageType.MemberAdded) {
	label = `${change.member.name ?? 'Someone'} joined`;
}
```

A member `members` do not list has a `contact` and `name` only when the
message `sender` is that member (they left on their own); whoever removed or
added someone else is not credited with them. A member who just joined is
not in a `thread` fetched earlier: fetch the thread again on `MemberAdded`
(every member receives it).

Any other system message (a custom flow notice) is about its `sender`.

The socket's `MemberAdded` / `MemberLeft` events carry no name, time or
`seq`, so the timeline does not show them as entries: the system message is
the entry, and it survives a reload.

## Typing

```ts
import { createThreadTyping } from '@webitel/chat-web-sdk';

const typing = createThreadTyping({
	thread,
	socket,
});
typing.subscribe(() => showTyping(typing.getSnapshot().typing));

input.addEventListener('input', () => typing.notifyTyping());
// after sending
typing.stopTyping();
```

`getSnapshot().typing` lists who is typing, `{ member, previewText? }`. Each
entry lasts the event's `timeoutMs`, or until that member's message arrives.
`notifyTyping(previewText?)` can be called on every keystroke: it sends at
most once per `resendMs` (option, default 4000 ms), with the `timeoutMs`
option (default 6000 ms, server max 30000). A failed send lets the next
keystroke try again.

### Typing in a thread list

To show "typing…" on thread previews without opening each thread, create one
`createTypingTracker` for the app, next to the socket. It follows the
`Typing` events of every thread from one subscription:

```ts
import { createTypingTracker } from '@webitel/chat-web-sdk';

const tracker = createTypingTracker({
	socket,
});
tracker.subscribe(() => renderList(tracker.getSnapshot().byThread));

// in a row: who is typing in this thread
tracker.getThread(thread.id); // [] when nobody is
```

`getThread(id)` returns the same array until that thread changes, so a
memoised row re-renders only for its own thread. Give the tracker to the open
thread too, so both read the same state and the thread adds no subscription
of its own:

```ts
const typing = createThreadTyping({
	thread,
	tracker,
});
```

The thread's `dispose()` leaves the tracker running; `tracker.dispose()` on
logout.

### Why typing is not part of the timeline

- **Rendering.** Typing changes several times a second (events, expiries);
  the message list should not re-render with it. A separate store re-renders
  only the "…is typing" line.
- **Different data.** The timeline keeps stored, ordered messages (`seq`,
  history, catch-up) with pure update functions. Typing is never stored, has
  no order and is gone after a reload.
- **Different consumers.** Typing without a timeline (thread list previews),
  and a timeline without typing (a read-only view) are both common.

## Thread previews

Each thread's row in a thread list, kept current without opening the
threads: its newest message, the caller's unread count and the update time,
the list order, plus the tab counters.

```ts
import {
	createThreadPreviews,
	createThreadsService,
	THREAD_PREVIEW_FIELDS,
} from '@webitel/chat-web-sdk';

const threadsService = createThreadsService(serviceConfig);
const previews = createThreadPreviews({
	socket,
	self: (await getAccount()).contact,
	threadsService,
	counters: true,
});

const { items } = await threadsService.fetchThreads({
	size: 30,
	fields: [
		...THREAD_PREVIEW_FIELDS,
	],
});
previews.seed(items); // and every next page

previews.subscribe(() => renderList(previews.getSnapshot()));
// rows in order: previews.getSnapshot().order → thread ids, newest message first
// a row: previews.getThread(id) → { lastMessage, unreadCount, updatedAt }
// tab badges: previews.getSnapshot().counters
```

What moves each row:

| Change                                                                             | Preview                                                                                                                                                                      |
| ---------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| a `fetchThreads` page, `seed(threads)`                                             | starts (or resets) the row from the server: its last content message (`lastContentMsg`, else a non-system `lastMsg`), `unreadCount`, `updatedAt`; a newer live message stays |
| `ThreadMessage`                                                                    | the newest message (a system one keeps the message shown); unread + 1 unless it is the caller's (`self`)                                                                     |
| `MessageEdited` / `MessageDeleted` of the newest message                           | its body / `deleted`                                                                                                                                                         |
| the caller read it here: a timeline given `previews`, or `applyRead(id, upToSeq?)` | unread 0 when the read covers the newest message; re-fetched otherwise                                                                                                       |
| the caller read it elsewhere: `MessageStatus` `read` from the caller               | the event's `unreadCount`                                                                                                                                                    |
| `ThreadCreated` / the caller's `MemberLeft`                                        | added / removed                                                                                                                                                              |
| reconnect, the tab visible again                                                   | every held thread re-fetched                                                                                                                                                 |

Fetch seed pages with `fields: [...THREAD_PREVIEW_FIELDS]`, as the previews'
own re-fetches do: the default answer has no `last_msg`.

The rows follow the socket. Only what it cannot tell is re-fetched through
`threadsService`, after changes settle (`refetchDelayMs`, 1 s):

- a thread first heard of live: no event carries its unread count, so it is
  `undefined` until fetched;
- a read up to the middle of a thread: how many are left after it is the
  server's count;
- every held thread after a reconnect or a return to the tab: the events
  missed meanwhile;
- the counters, when a thread became unread or read, was added or left:
  they count threads the app has not loaded, and no event carries them.

Without `threadsService` the previews follow the socket only.

`applyRead` sends nothing: reading is `timeline.markRead()` or
`thread.markRead()`, which tell the server. `applyRead` only tells the
previews, for an app that reads without a timeline.

`getThread(id)` returns the same object until that thread changes, so a row
re-renders only for its own thread. `getSnapshot().order` lists the held
threads newest message first, the same array until the order changes; pass
`sort` for another order, e.g. pinned threads first:

```ts
import { compareByLastMessage } from '@webitel/chat-web-sdk';

createThreadPreviews({
	socket,
	sort: (a, b) =>
		Number(isPinned(b.threadId)) - Number(isPinned(a.threadId)) ||
		compareByLastMessage(a, b),
});
```

Which threads are listed, tabs and paging stay the app's: show the ids of
`order` that the current tab holds.

Why one store over the socket, and what it re-fetches: [ADR 9](adr/0009-thread-previews-follow-the-socket.md).

Pass the store to the open thread's timeline so reading there clears the
row at once:

```ts
const timeline = createThreadTimeline({
	thread,
	socket,
	previews,
});
```

Whether the server sends the caller's own `read` to the caller's other
sessions is not confirmed: if it does not, a read on another device shows
after the next reconnect or return to the tab.

## In a framework

The snapshot follows the external-store contract, so no adapter is needed.

**React**

```tsx
const snapshot = useSyncExternalStore(timeline.subscribe, timeline.getSnapshot);
```

**Vue**

```ts
const snapshot = shallowRef(timeline.getSnapshot());
const stop = timeline.subscribe(() => {
	snapshot.value = timeline.getSnapshot();
});
onBeforeUnmount(() => {
	stop();
	timeline.dispose();
});
```

The Vue example (`examples/vue/src/composables/use-active-chat.ts`) does this
for the open thread.

## Your own store: the update functions

The timeline is built from pure functions you can call yourself. Each takes a
`ThreadTimelineState` and returns a new one, keeping the identity of the
messages it did not change.

| Function                                                                      | Applies                                                                                                                                                                                                                                                                                                                                  |
| ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `createTimelineState(threadId)`                                               | an empty state                                                                                                                                                                                                                                                                                                                           |
| `applyHistoryPage(state, page, { replace?, hasOlder?, shownWhenRequested? })` | a page of `ChatMessage`s (`toChatMessage(message, { threadId })` converts `IMessage` / `ISocketMessage`; pass `threadId`, since items of another thread are ignored). With `replace`, pass `shownWhenRequested`: `state.messages` as they were when you requested the page                                                               |
| `applySocketEvent(state, { name, payload })`                                  | `ThreadMessage`, `MessageEdited`, `MessageDeleted`, `MessageReaction`, `MessageStatus`, `InteractiveCallback`                                                                                                                                                                                                                            |
| `applyUpdates(state, threadChanges)`                                          | one thread's entry from `fetchUpdates`                                                                                                                                                                                                                                                                                                   |
| `applyReadStates(state, readStates)`                                          | members' read positions as REST sends them: `thread.readStates`, or an updates entry's                                                                                                                                                                                                                                                   |
| `applyActionResult(state, { action, … })`                                     | the caller's own `edit` / `delete` / `react` / `answerInteractive` from their response, and `send` / `sent` / `sendFailed` (`{ sendId, failure? }`: the unsent message becomes `failed` with `failure`, `send_failed` when not given) / `sendAborted` (removes the unsent message of a send you aborted); `action` is a `TimelineAction` |

Events and changes for other threads return the state unchanged. The rules
they apply are the ones the timeline uses:

- an edit with a lower `version` than the one shown is ignored;
- `replacedBy` removes a message, and other deletions leave a tombstone;
- a reaction event replaces the whole bar;
- read positions only move forward;
- a server message replaces the unsent one with the same `sendId`;
- a page with `replace` keeps what it could not have had yet: unsent
  messages, and those shown since it was requested (`shownWhenRequested`:
  live ones that arrived while it loaded, a send confirmed meanwhile). What
  was shown before the request and is missing from the page is dropped,
  newer messages too: the server no longer has them.
