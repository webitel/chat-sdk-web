# 7. The socket acks delivery by default

Date: 2026-12-03

## Status

Accepted. Implemented in #65; not released yet (CHANGELOG, Unreleased).

Since: `ackDelivery: false` stops only the client's live acks. The
timeline's `ack({ threadId, seq })` after a load or catch-up still confirms,
so an observer that uses the timeline gives it a socket whose `ack` does
nothing ([socket](../socket.md#delivery-acknowledgements)).

## Context

im-delivery-service counts a message as delivered to a member only when one
of the member's sockets sends a `ClientCommand`:

- `{ "type": "ack", "event_id": "<envelope id>" }` for an event received live;
- `{ "type": "ack", "thread_id": "…", "seq": N }` for messages fetched over
  REST, typically after a reconnect: everything up to `seq` is delivered.

An ack records the session as having the event, reports `delivered` to
im-thread-service (the sender's `MessageStatus`), and keeps the push handler
from notifying that member's devices once its timeout runs out.

Until now the SDK sent nothing but the auth frame and dropped the
envelope `id` while parsing. Messages received over the socket never became
`delivered`, and recipients with the chat open could still get a push for
each of them.

Options:

1. **Leave acks to the app** (`socket.ack()` only). Every app has to know the
   protocol detail, and one that forgets gets no delivery and extra pushes.
2. **Ack live messages automatically, on by default**, with an option to turn
   it off and `ack()` for the rest.
3. **Ack every event**, not only messages. The server resolves live acks
   through a message reference, so acks for other events do nothing.

## Decision

Option 2.

- The client acks each `ThreadMessage` by its envelope id **after** its
  subscribers have run: the app had the message. Not when a subscriber
  dropped the socket meanwhile.
- `ackDelivery: false` turns it off, for clients that must not confirm
  delivery (an observer of other people's chats).
- `socket.ack({ eventId } | { threadId, seq })` sends a command by hand and
  returns `false` while no accepted socket exists.
- `createThreadTimeline` acks its thread's newest `seq` after every load and
  catch-up, and again on `Connected` if the socket was not accepted when the
  page loaded.
- Delivery is not read: the `read` command is not wrapped, reads go through
  the REST `markRead` as before.

## Consequences

- Upgrading changes behaviour without code changes: senders start seeing
  `delivered`, and recipients with an open chat stop getting pushes for it.
  CHANGELOG calls this out.
- An app that keeps history itself must call `socket.ack({ threadId, seq })`
  after fetching, or fetched messages stay undelivered.
