# 8. A message's delivery status is derived, not stored on it

Date: 2026-12-07

## Status

Accepted. Implemented in #73.

Since #67, "unsent" means a message still under its `sendId` (the server
never got it). Any message whose `status` is `sending` / `failed` reports
it, including one the server has but could not deliver to a member.

## Context

A chat shows on each of the caller's messages whether it was delivered or
read ("✓" / "✓✓", "read by 2 of 3"). The server does not send that per
message. It sends read positions per member:

- `thread.readStates` and the updates' `readStates`: each member's
  `readUpToSeq` / `deliveredUpToSeq`;
- the live `MessageStatus` `delivered` / `read` with `upToSeq`.

A message's status follows from its `seq` and those positions: delivered to
whoever has `deliveredUpToSeq >= seq`, read by whoever has
`readUpToSeq >= seq`. The timeline state already keeps the positions in
`readStates` by member (ADR 6).

Options:

1. **Store the status on each `ChatMessage`** (`message.delivery`), updated
   by the timeline's update functions whenever a position moves.
2. **Derive it on demand**: a pure `getMessageDelivery(state, message)`
   that reads `readStates` and the caller's member id.
3. **A memoized selector on the snapshot** (`snapshot.deliveryOf(id)`):
   option 2 with a cache.

Against option 1:

- **One event, many messages.** A single `read upToSeq: 42` changes the
  status of every message up to 42. Each would become a new object, so every
  bubble re-renders, against ADR 6's rule that an update keeps the identity
  of the messages it did not change. With option 2 the event changes one
  entry of `readStates`; the messages stay as they were.
- **Two copies of one fact.** Read positions arrive from history, the
  socket, catch-up and the rule that read implies delivered. Every path
  would have to update the positions and the messages alike, or they
  disagree.
- **It depends on who asks.** "Read" means read by someone other than the
  sender and the caller, and `mine` needs the caller's member id. The update
  functions are pure and serve apps' own stores too (ADR 6); none of them
  knows the caller, and option 1 would make every one take it.
- **Cost.** Option 1 works on every message times every member on each
  event, scrolled off or not. Option 2 runs for the bubbles on screen, over a
  thread's handful of members.

## Decision

Option 2. `getMessageDelivery({ readStates, selfMemberId }, message)`
returns `{ mine, status, readBy, deliveredTo }`. It takes a timeline
snapshot, which carries `selfMemberId` when the timeline has `self`, or the
state of an app's own store with the caller's member id. Unsent messages
report their own `sending` / `failed`.

Option 3 is left until an app needs it: the function is cheap, and a cache
can be added on top without changing its result.

## Consequences

- Apps call `getMessageDelivery(snapshot, message)` when rendering a bubble,
  instead of reading a field. A bubble that renders it re-renders when the
  snapshot changes; one that does not, does not.
- `ChatMessage` keeps only what the server says about the message itself;
  everything about other members stays in `readStates`.
- Results with nobody in `readBy` / `deliveredTo` share one frozen empty
  array, so a bubble comparing them sees no change.
