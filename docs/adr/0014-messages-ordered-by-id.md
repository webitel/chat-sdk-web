# 14. Messages are ordered by `id`, not by `seq`

Date: 2026-12-31

## Status

Accepted.

## Context

`seq` is a message's number in its thread, and it counts from 1 in each one.

When a guest logs in, the server merges the customer's earlier thread into the
guest's one. The history then has the messages of both, and each message keeps
the `seq` of the thread it was written in. So there are two messages with
`seq` 1, two with `seq` 2, and so on: ordered by `seq`, the two conversations
mix.

A message's `id` is a UUIDv7: it starts with the time the message was created,
so ids sort by time across threads. The server orders history by `id` too, and
the backend team asked clients to do the same.

## Options considered

1. **Order by `id` only in the widget**, where guests log in. The operator
   opens the same merged thread in Workspace and would still see it mixed.
   Paging would be wrong as well: `loadOlder` asks for the page before the
   oldest message shown, so the timeline has to know the order itself.
2. **Order by `id` only in merged threads.** Two orders to keep, and a thread
   would change its order when an earlier one is merged into it.
3. **Order by `id` in every thread.**

## Decision

Option 3. `sortMessages` orders the timeline's messages by `id`.

- A message without a `seq` (sending, just sent, or not sent) has no server
  `id` to order by. It goes last; one that failed stays where it failed.
- `seq` is still what read and delivery positions count by, within the thread's
  own messages. A message of an earlier thread has an `originThreadId`, and its
  `seq` is left out of them.

## Consequences

- A merged thread shows in time order in every app on the SDK, with no sorting
  of their own.
- The order relies on the server's ids being UUIDv7.
- Within a burst, the order by `id` can differ from the order by `seq`, so the
  last message shown may not have the highest `seq`. `ack` and `markRead` look
  for the highest `seq` instead of taking the last message.
