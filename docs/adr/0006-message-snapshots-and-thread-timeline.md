# 6. Messages are snapshots; the SDK keeps chat state with pure updates and an optional thread timeline

Date: 2026-12-01

## Status

Accepted. Implemented in #57–#62 (merged). It follows the endpoints wrapped in #46–#54 (edit, delete, react, read,
typing, `fetchUpdates`). The question came up in the review of #46: should
`message.edit()` update the message it was called on?

Since: the sketches below differ from what shipped. #59 settled the update
functions as `applyHistoryPage(state, page, { replace?, hasOlder? })`,
`applySocketEvent(state, { name, payload })` and
`applyActionResult(state, { action, … })`, with read positions kept per
member in `readStates`. The timeline grew: delivery acks (#65, ADR 7),
`answerInteractive` and `TimelineAction` (#66), replies, `retry`,
`sendLocation` / `sendContact` (#67), `createTypingTracker` (#70),
`applyReadStates` (#72), `self` and `getMessageDelivery` (#73, ADR 8),
thread previews (#76, ADR 9). [docs/timeline.md](../timeline.md) describes
the current API.

## Context

Since 0.0.24 the SDK receives every event the delivery service pushes (ADR 2,
ADR 3). With #46–#54 it can also send each of them. What it does not do is keep
anything up to date. Entities are snapshots: `createMessage` / `createThread`
copy the REST or socket payload, and their methods send a request and return
the response. `thread.addMember()` does not touch `thread.members`, and
`message.edit()` does not touch `message.body`.

So every app reconciles state itself, and the rules for that are not obvious:

- an edit carries a `version`; an older one arriving late must be ignored;
- a `MessageDeleted` with `replacedBy` is a failed message replaced by its
  retry: drop it without a tombstone;
- `MessageReaction` is the whole bar after the change: replace, do not merge;
- `MessageStatus` moves `read` / `delivered` watermarks by `upToSeq`, or marks
  one message `failed`;
- `Typing` expires after `timeoutMs`, and the next message from that member
  ends it;
- after a drop or a `Resync`, `fetchUpdates` returns changes to merge into what
  is already shown. Its cursor must not be taken from `Connected` before the
  catch-up, or the gap is skipped;
- history (REST, `IMessage`) and live messages (socket, `ISocketMessage`) have
  different shapes (ADR 2), yet they live in one list.

The Vue demo's `use-active-chat.ts` (in #54) is about 400 lines of exactly this, and the
review of #54 still found four bugs in it. The SDK is integrated by developers
outside the team, in different frameworks, so each of them would write and debug
the same code again.

Two constraints:

- The socket client has no way to unsubscribe. `onMessage`, `onState` and
  `onReconnected` return nothing (ADR 1 lists it as a gap), so nothing built on
  them can be disposed.
- Unknown: whether the caller's own sessions receive `MessageEdited`,
  `MessageDeleted` and `MessageReaction` for the caller's own actions. If not,
  the response is the only update the sender ever gets.

## Options considered

1. **Messages subscribe to socket events and update themselves.** Each message
   needs the socket client, so a thread has N listeners. Without an unsubscribe
   they leak. History and socket messages would behave differently, and the
   data model gets tied to the transport.
2. **Methods change their own instance** (`edit()` writes `body`). It works for
   the caller's own actions only, not for anyone else's. Vue notices the change
   because the method runs on the reactive proxy; React and other immutable
   stores do not. Reactions can only be guessed, because the response has the
   caller's emoji, not the bar.
3. **Each message emits `updated`.** Something still has to send each socket
   event to the right message by id. That is a registry, so a store in all but
   name, with one listener per message on top.
4. **Keep it the app's concern** (today). This is simple and works with any
   framework, but it is the duplicated, error-prone code described above.
5. **Pure update functions, plus an optional per-thread store built on them.**

## Decision

Option 5, in layers. Each layer is usable without the next.

**Entities stay snapshots.** `IMessage`, `ISocketMessage` and `IThread` methods
send the request and return the response; they never change the instance.
That is how #46–#54 already behave, and the docs say so.

**One message shape: `ChatMessage`.** `toChatMessage(message)` turns an
`IMessage` or an `ISocketMessage` into one plain, read-only view model:

- `createdAt`, `editedAt` and `seq` as numbers;
- `type` as the socket's string (`text`, `image`, …), with REST's numeric codes
  mapped;
- `sender` as a peer `{ id, contact, role }`;
- `threadId` always set (filled in from the thread when the REST item lacks it);
- `reactions`, `deleted` / `deletedAt` and `status` (`sending`, `sent`,
  `failed`) as optional fields that the updates below maintain.

Once WMSG-529 unifies the two wires, `toChatMessage` shrinks to a pass-through.

**Pure update functions, exported.** `ThreadTimelineState` is
`{ messages: readonly ChatMessage[], readUpToSeq, deliveredUpToSeq, hasOlder, … }`,
ordered by `seq`. Each function returns a new state and keeps the identity of
every message it did not change, so `===` checks and memoised rendering work:

- `applyHistoryPage(state, page, 'older' | 'newer' | 'replace')`;
- `applySocketEvent(state, name, payload)` for `ThreadMessage`, `MessageEdited`,
  `MessageDeleted`, `MessageReaction` and `MessageStatus` (events for other
  threads are ignored);
- `applyUpdates(state, threadChanges)` for `fetchUpdates` results;
- `applyActionResult(state, action, response)` for the caller's own `edit`,
  `delete` and `react`, so the sender sees the result whether or not the socket
  echoes it.

The rules listed under Context live here once, with tests: newest `version`
wins, `replacedBy`, whole-bar reactions, status watermarks, de-duplication by
`id` and by `sendId`. Apps with their own store (Pinia, Redux, Zustand) call
these directly.

**`createThreadTimeline({ thread, socket, pageSize? })`**, an optional store.
It wires the updates to the SDK:

- it loads the newest page and pages older with `loadOlder()`;
- it listens for its thread's socket events;
- on `Resync` and after `onReconnected` it calls `fetchUpdates` from the
  latest cursor it saw, and reloads the newest page when the answer is
  `resync: true`;
- it sends through its own actions: `send` (shown at once as `sending`, matched
  to the socket echo by `sendId`), `edit`, `delete`, `react` and `markRead`.
  Each applies its result;
- it exposes `getSnapshot()`, `subscribe(listener) → unsubscribe` and
  `dispose()`.

This is the external-store contract: React's `useSyncExternalStore`, a Vue
`shallowRef` updated from `subscribe`, or a Svelte store. Adapters for
particular frameworks stay out of the SDK; the docs show both.

**`createThreadTyping({ thread, socket })`** on the same pattern: who is typing
now, with expiry. Its `notifyTyping()` sends `sendTyping` at most once per
window.

Typing is a store of its own, not part of the timeline snapshot:

- it changes several times a second, and in the timeline every change would
  be a new snapshot and a re-render of the message list;
- it is never stored and has no `seq`, so it does not fit the pure update
  functions over history and catch-up;
- thread lists need typing without a timeline, read-only views a timeline
  without typing.

Added later: **`createTypingTracker({ socket })`** follows typing in every
thread from one subscription, for "typing…" on thread previews. Its
`getThread(id)` keeps the same array until that thread changes. A thread's
`createThreadTyping({ thread, tracker })` reads from it instead of the
socket.

**Prerequisite:** `onMessage`, `onState` and `onReconnected` return an
unsubscribe function. Going from `void` to a function breaks nobody.

## Consequences

- Additive: a new public API, no breaking change. Apps choose between the
  entities with their own state, the update functions inside their own store,
  or the timeline.
- `ChatMessage` is a third message type next to `IMessage` and
  `ISocketMessage`. It is the one apps should render; the other two remain what
  the REST and socket layers return.
- One timeline per open thread holds that thread's loaded messages. The app
  disposes it when the thread closes; the SDK does not cache across threads.
- The Vue demo's `use-active-chat.ts` becomes a thin wrapper around a timeline;
  that migration is the first real test of the API.
- `loadOlder()` relies on history paging working: the cursor fix in #55.
- Open, to settle with the backend: whether senders receive their own events
  (it changes nothing in the design, only whether `applyActionResult` is the
  sole update), and whether REST history items always carry `threadId`.
- Not covered: a list of threads (unread counts, last message, order) kept up
  to date the same way. It is the natural next timeline-like store, and left
  for its own decision.

## Rollout

Stacked PRs, each with tests:

1. Socket: `onMessage` / `onState` / `onReconnected` return an unsubscribe (#57).
2. `ChatMessage` and `toChatMessage`, with the REST type-code map (#58).
3. The update functions and `ThreadTimelineState`, tested rule by rule (#59).
4. `createThreadTimeline`: paging, socket wiring, catch-up, actions,
   optimistic `send`, `dispose` (#60).
5. `createThreadTyping` and the typing throttle (#61).
6. `docs/timeline.md` (React and Vue snippets), and the Vue demo moved onto the
   timeline (#62).
