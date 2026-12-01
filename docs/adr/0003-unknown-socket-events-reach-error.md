# 3. Unknown socket events reach `Error` subscribers

Date: 2026-12-01

## Status

Accepted. Shipped in 0.0.24 (#37, #39).

## Context

The delivery service started pushing events the SDK did not know
(`message_edited_event`, `typing_event`, `resync_event`, …). The SDK's `if` per
event fell through, the frame failed to parse, and apps saw an `Error` message
("SDK failed to parse incoming socket event") for every edit or keystroke.

While adding the events, the question was what an event the SDK does not know
yet should do in the future:

1. **Drop it silently.** Nothing breaks, but a missing feature is invisible.
2. **Drop it with a `console.warn`** — once per event name, or every time. The
   SDK is integrated by developers outside the team; console output from a
   library is noise they cannot route, and once-per-name hides frequency.
3. **Keep reporting it as an `Error` message.** Explicit, and goes through the
   one channel apps already handle.

## Decision

Option 3; the SDK does not log.

- `processSocketEventPayload` finds the event by the `ChatsSocketMessage`
  values, which are the camelCased payload keys. A frame that matches none
  throws `Unknown event: <payload>`.
- `ChatsSocketClient` catches it like any parse failure and emits
  `ChatsSocketMessage.Error` with `code: -1`, the SDK message, and
  `details.cause` holding the thrown message.
- Adding an event is an enum value plus its payload type; no dispatch code.

## Consequences

- When the backend ships a new event before the SDK knows it, apps get an
  `Error` with `code: -1` per frame until they update the SDK. `docs/socket.md`
  says so.
- `Error` subscribers must not treat `code: -1` as fatal: the socket stays
  connected. Server errors carry other codes.
- An app that wants the old silent behaviour filters `code: -1` with
  `details.cause` starting with `Unknown event:`.
