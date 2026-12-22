English | [Українська](uk/updates.md)

# Updates (catching up)

A [thread timeline](timeline.md) catches up by itself. Use `fetchUpdates`
directly when you keep the state yourself.

`POST /v1/updates` returns what changed across the caller's threads since a
cursor. Use it instead of re-fetching every thread when the socket missed
events: after `onReconnected`, on `Resync`, or when `Connected` reports an
`updatesCursor` different from the one you saved (cursors are opaque).

```ts
import { createUpdatesService } from '@webitel/chat-web-sdk';

const updatesService = createUpdatesService(serviceConfig);

const { cursor, resync, threads } =
	await updatesService.fetchUpdates(savedCursor);
savedCursor = cursor;
```

- **`cursor`**: pass it to the next call. Start from the `updatesCursor` of
  `fetchThreads()` (or of a history page): without a cursor the answer is
  always `resync: true`. Socket events carry the latest one too
  (`updatesCursor`), so keep it up to date from them.
- **`resync: true`**: the cursor was empty, unusable, or more than 1000
  changes behind. Reload the thread list, then continue from the returned
  `cursor`.
- **`threads`**: only the threads that changed. Each entry
  (`UpdatesThreadChanges`) has:

| Field                                   | What changed                                                                                                 |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `threadId`                              | the thread                                                                                                   |
| `dialog`                                | the thread itself, as an `IThread`, when it is new to the caller or changed (no `lastMsg`: use `topMessage`) |
| `messages`                              | new or edited messages, as `IMessage` (with `threadId`, so `markRead()` works)                               |
| `topMessage`                            | the latest message, as `IMessage`                                                                            |
| `deletedMessageIds` / `deletedMessages` | removed messages; prefer `deletedMessages` (`deletedAt`, `deletedBy`, `replacedBy` as on `MessageDeleted`)   |
| `readStates`                            | members' `readUpToSeq` / `deliveredUpToSeq`                                                                  |
| `memberChanges`                         | members added or removed                                                                                     |
| `tags`                                  | the caller's tags on the thread (`items`)                                                                    |
| `unreadCount`                           | unread messages for the caller                                                                               |
| `left`                                  | the caller left the thread                                                                                   |

Like the rest of the REST API, int64 fields (`seq`, `unreadCount`, timestamps)
are strings. Thread variables and message `metadata` are copied as sent; tag
names and ids are not case-converted.
