# 12. A failed message carries one failure code

Date: 2026-12-15

## Status

Accepted. Amended on 2026-12-28: two SDK codes for the files it uploads
(see [Amendment](#amendment-2026-12-28-the-sdks-upload-codes)).

## Context

A UI shows a failed message with the reason it failed ("Not sent: the file
is too large ⟳ Retry"), one text per reason. A message is `failed` for one
of three things, and each says why in its own way:

- **The server could not deliver it to a member, seen in history:**
  `HistoryMessage.failures[]`, one `{ error: { code, message }, member }`
  per member it did not reach.
- **The same, live:** `MessageStatus` with `status: 'failed'`, one event per
  member, with `error: { code, message }`.
- **The server rejected the send itself:** the request throws. There is no
  delivery code, only the HTTP status and the API error body
  (`{ id: 'api.…', detail }`). A file over the size limit answers 413 or
  the error id `api.file_too_large`; a file the server refuses answers 422
  `api.file_rejected`.

The backend's delivery codes are a fixed list, the same for every channel:
`file_too_large`, `file_unavailable`, `unsupported_media`,
`recipient_unavailable`, `channel_unavailable`, `send_failed`. An unknown
code means `send_failed`. `error.message` is the channel's raw text and is
never meant for logic.

## Decision

`ChatMessage.failure` is `{ code, message? }`, set only together with
`status: 'failed'`. `code` is a `ChatMessageFailureCode`, an enum (a
const object and its value type, like `TimelineAction`) whose values are the
backend's list as it is, so one set of UI texts covers all three sources. `message` is raw
text for logs and tooltips.

- A code the SDK does not know reads as `send_failed`.
- History takes the first member's error. Live, the newest member's event
  replaces the reason shown.
- A rejected send reads the thrown error:
  - HTTP 413, or error id `api.file_too_large` with any status:
    `file_too_large`;
  - HTTP 422 `api.file_rejected`: `send_failed`, with the server's `detail`
    as `message`. The list has no code for a refused file, and
    `unsupported_media` is the channel's verdict, not the server's;
  - anything else (other statuses, the network, the SDK's own errors):
    `send_failed`, without a text.
  An aborted send has no failure: it is removed.
- `failure` goes wherever `status` stops being `failed`: a history or
  catch-up copy without failures, a confirmed send, a retry (a new
  message), a discard, a deletion (a tombstone is not retried). The socket's `ThreadMessage` carries no failures, so
  its copy of a message keeps the failure the server reported for its id.

## Consequences

- A UI picks its text by `code` alone and needs no knowledge of HTTP or of
  channels. `message` may be shown as detail, never branched on.
- A new backend code shows as `send_failed` until the SDK adds it to the
  type.
- A file refused by the server (422) and a generic rejection share
  `send_failed`; only `message` tells them apart, for a human.
- A message that failed for several members shows one reason, not a list.

## Amendment (2026-12-28): the SDK's upload codes

### Context

A send with files uploads them first (the IM media endpoint, or storage),
then sends the message. Both throw HTTP errors, and the codes above can't
tell them apart: a 403 of the antivirus and a 403 of a closed thread were
both `send_failed`, so a UI guessed by HTTP status and told the guest their
file was blocked when it was the thread.

The backend has no separate codes for this: the storage refuses with 422
(the domain's file policy: type or size, one id `api.file_rejected` for
both) or 403 (the antivirus, or its rights), and the IM gateway passes these
on. Which step failed is known only to the SDK.

### Decision

- A failed upload rejects with a `MessageUploadError`, the upload's own error
  in its `cause`. An aborted upload rejects as it is.
- Two codes, the SDK's own, join the list:
  - `file_rejected`: the server refused a file. An upload answered 422 or
    403, or a send answered 422 `api.file_rejected`; the server's `detail` as
    `message`;
  - `upload_failed`: an upload that failed otherwise (the network, a server
    error, a lost upload session): a retry may work.
- 413 or `api.file_too_large` stays `file_too_large` at either step.
- Anything else of the send itself stays `send_failed`.

### Consequences

- A UI tells a refused file, a file that did not upload and a message that
  was not sent apart by `code` alone, as the rest of this ADR intends.
- The list is no longer only the backend's: these two codes never come in
  `failures[]` or `MessageStatus`.
- The antivirus and the storage's rights share `file_rejected`: only the
  server's text tells them apart, for a human.
- An app that branched on `send_failed` for a refused file (422) gets
  `file_rejected` now.
