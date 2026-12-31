# 12. A failed message carries one failure code

Date: 2026-12-15

## Status

Accepted.

## Context

A UI shows a failed message with the reason it failed ("Not sent: the file
is too large ⟳ Retry"), one text per reason. A message is `failed` for one
of four things, and each says why in its own way:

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
- **The files did not upload:** a send with files uploads them first (the IM
  media endpoint, or storage), and that request throws the same kind of
  error. The storage refuses a file with 422 (the domain's file policy: type
  or size) or 403 (the antivirus, or its rights), and the IM gateway passes
  these on. A closed thread answers 403 too, but to the send, so the status
  alone does not tell a refused file from a refused message. Which step failed
  is known only to the SDK.

The backend's delivery codes are a fixed list, the same for every channel:
`file_too_large`, `file_unavailable`, `unsupported_media`,
`recipient_unavailable`, `channel_unavailable`, `send_failed`. An unknown
code means `send_failed`. `error.message` is the channel's raw text and is
never meant for logic.

## Decision

`ChatMessage.failure` is `{ code, message? }`, set only together with
`status: 'failed'`. `code` is a `ChatMessageFailureCode`, an enum (a
const object and its value type, like `TimelineAction`): the backend's list as
it is, and two codes of the SDK's own for the files it uploads, `file_rejected`
and `upload_failed`. One set of UI texts covers all four sources. `message` is
raw text for logs and tooltips.

- A code the SDK does not know reads as `send_failed`.
- History takes the first member's error. Live, the newest member's event
  replaces the reason shown.
- A rejected send reads the thrown error:
  - HTTP 413, or error id `api.file_too_large` with any status:
    `file_too_large`;
  - HTTP 422 `api.file_rejected`: `file_rejected`, with the server's `detail`
    as `message`. `unsupported_media` is the channel's verdict, not the
    server's;
  - anything else (other statuses, the network, the SDK's own errors):
    `send_failed`, without a text.
- A failed upload rejects the send with a `MessageUploadError`, the upload's
  own error in its `cause`, which is read the same way:
  - HTTP 413, or error id `api.file_too_large`: `file_too_large`;
  - HTTP 422 or 403: `file_rejected`, with the server's `detail` as `message`;
  - anything else (the network, a server error, a lost upload session):
    `upload_failed`, without a text. A retry may work.
- An aborted send or upload has no failure: the message is removed.
- `failure` goes wherever `status` stops being `failed`: a history or
  catch-up copy without failures, a confirmed send, a retry (a new
  message), a discard, a deletion (a tombstone is not retried). The socket's `ThreadMessage` carries no failures, so
  its copy of a message keeps the failure the server reported for its id.

## Consequences

- A UI picks its text by `code` alone and needs no knowledge of HTTP or of
  channels. `message` may be shown as detail, never branched on.
- A new backend code shows as `send_failed` until the SDK adds it to the
  type.
- A UI tells a refused file, a file that did not upload and a message that was
  not sent apart by `code` alone.
- `file_rejected` and `upload_failed` never come from the backend, in
  `failures[]` or `MessageStatus`.
- The file policy, the antivirus and the storage's rights share
  `file_rejected`; only `message` tells them apart, for a human.
- A message that failed for several members shows one reason, not a list.
