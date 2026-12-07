# 2. Socket payloads are typed as the server sends them, apart from REST models

Date: 2026-12-01

## Status

Accepted. Shipped in 0.0.24 (#38). Backend unification requested in
[WMSG-529](https://webitel.atlassian.net/browse/WMSG-529).

Since: the SDK normalises the two shapes itself. `toChatMessage` turns
`IMessage` and `ISocketMessage` into one `ChatMessage` (ADR 6), so apps no
longer need their own union. The `Pick<IMessage, …>` on `ISocketMessage`
grew with #46–#53 to `edit`, `delete`, `react`, `markRead`,
`sendInteractiveCallback`, `forward` and `fetchRevisions`.

## Context

The same entities reach the SDK over two wires that disagree:

| | REST (im-api-gateway, grpc-gateway protojson) | Socket (im-delivery-service, Go `encoding/json`) |
| --- | --- | --- |
| int64 (`createdAt`, `editedAt`, `seq`, sizes) | strings | numbers, Unix ms |
| message `type` | `int32` code (1 text, 2 document, 3 image…), no enum | string: `text`, `image`, … |
| `sender` / members | `ThreadMember` | peer `{ id, contact, role }`, `role` as `ROLE_*` |
| attachments, reply, forward origin | generated `WebitelImApiGatewayV1*` | own shapes (e.g. image `name`, no `width`) |

`SocketMessageModel` picked `createdAt`, `editedAt` and `type` from the REST
`MessageModel`, typed `sender` / `to` as single contacts, and
`ChatsSocketMessage.ThreadMessage` handed out an `IMessage`. The types lied:
`createdAt` was typed as a string and arrived as a number, `type` as a number
and arrived as `'text'`, `sender` as a contact and arrived as a peer. Code
written against the types broke at runtime.

Options considered:

1. **Extend `MessageModel` and override the differing fields.** Most fields
   differ, so it is `Omit` over half the model; it breaks silently when the
   generated REST model changes, and still reads as "a REST message".
2. **Convert socket payloads to the REST shape in the SDK.** Maps strings to
   codes and numbers to strings on every frame, loses information (no enum for
   REST `type`), and hides a backend mismatch the backend should fix.
3. **Standalone socket types, written from the AsyncAPI spec and the Go code,**
   and ask the backend to unify the two wires.

## Decision

Option 3.

- **`Socket*Model` types describe the socket wire** (`SocketMessageModel`,
  `SocketThreadModel`, `SocketPeerModel`, `SocketMessageType`, the event
  payloads). REST types are reused only where the shapes are identical:
  `SocketContactModel` is a `Pick` of `ContactModel`; the reaction aggregate and
  `SocketPeerRole` match REST.
- **Every socket type names its REST counterpart in a comment**, with the
  differences, and links WMSG-529 where they differ. That is the checklist for
  collapsing them once the backend unifies.
- **`ThreadMessage` hands out `ISocketMessage`**:
  `SocketMessageModel` + `ServiceConfigurable` + `Pick<IMessage, 'markRead'>` —
  the socket's shape with the `Message` methods that work on it. History keeps
  returning `IMessage`.

## Consequences

- Breaking in 0.0.24: a `ThreadMessage` subscriber typed as `IMessage` no longer
  compiles. That is the point: the old type was wrong.
- Apps that keep history and live messages in one list normalise the two
  shapes themselves (the Vue example does, with a `ChatMessage` union).
- When WMSG-529 lands, the socket types collapse into the REST ones (or the
  reverse); the counterpart comments list what to check.
- A backend change to the socket schema needs a matching SDK change: review the
  AsyncAPI spec of im-delivery-service against these types.
