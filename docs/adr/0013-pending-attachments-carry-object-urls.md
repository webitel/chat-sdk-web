# 13. Pending attachments carry object URLs

Date: 2026-12-16

## Status

Accepted.

## Context

US_30.01 (AC_30.01.05) asks that an operator's own upload show in the chat
while it is being sent: a blurred preview of the image with a spinner, then
the image once sent. The timeline shows a send at once as a `sending`
`ChatMessage` (ADR 6), but until now its `images[]` / `documents[]` had a
name, mime and size, no `url`: the server has not stored the file yet, so
there is nothing to load. A UI that wants the preview has the `File` only in
the code that called `send`, and would have to match it to the message and
manage the URL itself.

The server's copy of the message differs from the send in two ways: it has
storage URLs, and an image comes back as a `document` message with
`documents[]`, not `images[]` (ADR 5). Until it arrives, a send the server
confirmed is shown as `status: 'sent'` with the send's content.

An object URL (`URL.createObjectURL(file)`) holds the file in memory until
it is revoked, so whoever makes one has to revoke it, once.

## Decision

- `toPendingMessage` gives each file a send uploads (`attachments.files`)
  `url = URL.createObjectURL(file)`. A file sent by reference
  (`attachments.uploaded`, a retry with `retryOf`) has none. The URL is a
  preview, never a reason for a send to fail: where the runtime has no
  `URL.createObjectURL` (some SSR runtimes, some test DOMs), or where it
  throws (Node's, which vitest's jsdom environment exposes, throws for
  anything but a `Blob`), there is none and the send goes on. A revoke that
  throws is not tried again.
- The timeline that made the URL owns it and revokes it once, when no
  message it shows has it any more:
  - the server's copy replaced the message's files (socket, history or
    catch-up). A copy with files replaces the shown `images` and
    `documents` whole, so a sent image's `images[]` go when its copy's
    `documents[]` come;
  - `discardUnsent` removed the message, or its send was aborted (or a
    retry with `retryOf` failed and was removed);
  - the message was deleted: a tombstone shows no files, though it still
    carries the revoked URL;
  - `dispose()`: every URL still owned. A send that settles after it
    changes nothing.
- A `failed` send keeps its URLs: it is still shown and can be retried.
  `retry` of a send the server never got removes it and sends it again as a
  new message, with new URLs; the old ones are revoked then.
- A send confirmed before its copy (`status: 'sent'`) keeps its URLs until
  the copy comes, so the image stays on screen.

## Consequences

- A UI shows a sending (or failed, not yet sent) image from `images[].url`
  or `documents[].url` with no file bookkeeping of its own. It must treat a
  `blob:` URL as safe to load, next to `https:`.
- A UI must not keep a message's `blob:` URL after the timeline dropped the
  message: it may be revoked. Rendering from the current snapshot is enough.
- A UI that shows a `failed` message differently (a "Not sent" placeholder)
  decides by `status`, not by the URL scheme: a failed send still has its
  `blob:` URL.
- Files stay in memory while their message is `sending`, `failed` or
  confirmed without a copy yet, at most until `dispose()`.
- The pure update functions (`applyActionResult`, `applySocketEvent`, …)
  make no URLs and revoke none: an app that builds its own store on them
  and puts its own object URLs in the `send` message owns revoking them.
  They do replace a message's files with its server copy's, as above.
