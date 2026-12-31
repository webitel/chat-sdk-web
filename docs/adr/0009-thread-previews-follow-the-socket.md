# 9. Thread previews: one store follows the socket, and re-fetches only what no event carries

Date: 2026-12-07

## Status

Accepted. Implemented in #76.

## Context

A thread list shows, on each row, the thread's newest message and the
caller's unread count, keeps the rows in order (the thread with the newest
message on top), and shows the tab counters ("Active 3 unread"). All of it
changes live: a message arrives in a thread nobody has open, the caller
reads a thread here or on another device, a thread is created or left.

What the server gives:

- `fetchThreads` pages: each thread's `lastMsg`, `unreadCount`, `updatedAt`;
- `fetchCounters`: per folder (active, snoozed, all) the number of chats and
  of chats with unread messages, over every thread the caller is in, loaded
  or not;
- socket events: `ThreadMessage`, `MessageEdited`, `MessageDeleted`,
  `MessageStatus` (`read` with `upToSeq` and the reader's `unreadCount`),
  `ThreadCreated`, `MemberAdded`, `MemberLeft`.

No event carries a thread's unread count on its own or the counters. An
event for them (`ThreadUnreadChanged`, WS-55) was proposed and never
confirmed.

Options:

1. **A timeline per listed thread** (ADR 6). Every row would be exact, but
   each timeline loads history, catches up on reconnect and keeps every
   message: dozens of threads cost dozens of history requests for one line
   of text each.
2. **Re-fetch the list on every event.** Always the server's view, but one
   request per message across every thread the caller is in, and each row
   lags by a round trip.
3. **One store over the socket, seeded from the pages the app fetches.**
   Events move the rows; only what no event carries is re-fetched, gathered
   for a moment so a burst costs one request.

## Decision

Option 3, `createThreadPreviews`.

- **Seeded, then live.** The app calls `seed()` with every page it fetches;
  each row starts from the server's `lastMsg`, `unreadCount` and
  `updatedAt`, keeping a live message newer than the fetch. Pages and
  re-fetches ask for them (`THREAD_PREVIEW_FIELDS`): the default answer has
  no `last_msg`. From there the
  socket moves it: a message moves the row and counts unread unless it is
  the caller's; an edit or deletion of the newest message shows; the
  caller's read clears it.
- **A preview holds all an item shows**: the thread's `members`, `channel` and
  `queue` too, as last fetched. The previews fetch some threads themselves
  (first heard of live, just created, after a reconnect), and the app does not
  see those answers, so its own copy of them would miss some. For the same
  reason the app does not add these fields to its own requests: the previews'
  re-fetches would not ask for them.
  A `channel` or `queue` the server did not return is `null`: `undefined`
  means "not fetched yet", and an item waiting for it would wait forever on an
  internal thread.
- **Re-fetch only what no event carries**, debounced (`refetchDelayMs`):
  - the unread count of a thread first heard of from a live message;
  - the channel and queue of a created thread;
  - a thread the caller joined: `MemberAdded` carries only ids. In a contact
    center it is the usual way in, as the thread exists before the agent;
  - what is left after a read up to the middle of a thread;
  - every held thread after a reconnect or a return to the tab, for the
    events missed meanwhile;
  - the counters, and only when a thread's unread state can have changed
    them: it became unread or read, was added or left, or events were
    missed. More unread in a thread that already counted changes nothing.
- **A thread not fetched yet is asked for again** (WS-265): an item with
  no client, channel or queue is of no use, and nothing else would fetch it
  before a reconnect. Up to 5 more times, twice as far apart each time, about a
  minute in all; after that the next event in the thread asks again. A thread
  already fetched is not retried: its item is only out of date.
- **The order is the store's; which threads a tab shows is the app's.**
  `snapshot.order` lists the held threads newest message first, or by the
  app's `sort` (pinned first, say). Tabs, filters and paging need the app's
  own queries, so the app picks which of those ids to show.
- **Reads applied locally have their own name.** `thread.markRead` and
  `timeline.markRead` send a read to the server. The previews' method only
  moves their own count, so it is `applyRead`, not another `markRead`; a
  timeline given `previews` calls it itself.
- **Identity as in ADR 6.** `getThread(id)` is the same object until that
  thread changes, and `order` the same array until the order does, so a row
  re-renders only for its own thread.
- **Pure steps apart from the wiring**, as the timeline does: the
  transitions (`toThreadPreview`, `withLiveMessage`, `sortThreadIds`, …)
  live in `state/threadPreviewsState.ts`, and `createThreadPreviews` wires
  them to the socket and the re-fetches.

## Consequences

- A thread list is one store and one socket subscription, whatever the
  number of threads; the requests left are the debounced re-fetches.
- Between an event and its re-fetch a row can show a count the client
  computed: a thread first heard of live has an `undefined` unread count
  until fetched.
- Counting unread locally assumes the server counts what the client counts
  (every message not the caller's). If it leaves out some messages (system
  messages, say), a row is off by those until the next fetch of that thread.
- The caller's reads on another device clear rows only if the server sends
  the caller's own `MessageStatus` `read` to their other sessions. Not
  confirmed yet; without it, those rows correct on the next re-fetch.
- If the server adds an unread-count or counters event (WS-55), the matching
  re-fetches become event handlers; the snapshot stays the same.
