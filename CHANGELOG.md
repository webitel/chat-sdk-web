# `@webitel/chat-web-sdk` Changelog

## [0.0.41] - 2026-12-31

### New features

- ADDED `clientId` in `createServiceConfig` and `createSocketConfig`: REST sends it as `X-Webitel-Client`, the socket with the token in its first frame. The gateway accepts a token from the app's own identity provider (a customer's JWT) only with it; a guest's token takes it too
- ADDED `headers` in `createServiceConfig`: the app's own headers for every REST request, an object or a getter read on each one
- ADDED the `ChatsSocketClientEventPayloadMap` type to the exports: the payload of each `ChatsSocketMessage`
- ADDED `originThreadId` on a `ChatMessage`: set on a history message of an earlier thread merged into this one (a guest's chat joined to the customer's on login), from the server's `origin_thread_id`. The message's `seq` counts in that thread
- ADDED `ChatMessageFailureCode.FileRejected` (`file_rejected`) and `UploadFailed` (`upload_failed`), the SDK's own codes for the files it uploads before a send: a refused file (an upload answered 422 or 403, or a send answered 422 `api.file_rejected`) and a file that did not upload (the network, a server error). See ADR 12
- ADDED `MessageUploadError`: a send with files that failed while uploading them rejects with it, the upload's own error in its `cause`

### Breaking changes

- CHANGED a send refused with 422 `api.file_rejected` fails with `file_rejected`, no longer `send_failed`; a send with files that failed in the upload rejects with a `MessageUploadError` instead of the upload's error

### Fixes

- FIX a thread's history with the messages of the threads merged into it: their `seq` counts in their own thread, so the messages are now ordered by `id`, as the server orders history, in every thread. See ADR 14. `ack` and `markRead` go up to the highest `seq` of the thread's own messages, a failed message keeps its place after it, `getMessageDelivery` and thread previews leave merged messages' `seq` out, and `edit`, `delete`, `react` and `answerInteractive` only warn in the console for them, as the API refuses. `applyHistoryPage` keeps every item of a page now, those of another thread too

### Internals

- TEST the client id on every REST request and in the socket's first frame on each connect attempt, none when it is empty, and both configs keep it; `headers` as an object and as a getter
- TEST merged threads' messages keep their `originThreadId` on conversion and through catch-up, are kept in history, page older from their cursor, get no delivery positions, are skipped by `ack` and `markRead` (which go up to the highest own `seq`, whatever the `id` order) and by thread previews, and can't be edited, deleted, reacted to or answered; messages are ordered by id
- TEST failure codes by the step that failed: upload (`file_too_large`, `file_rejected`, `upload_failed`) and send; an aborted upload and a refused send are not wrapped

## [0.0.40] - 2026-12-30

### New features

- ADDED `qScope` to the `searchLeft` params: `THREAD_SEARCH_QUERY_SCOPE_COUNTERPARTS` matches `q` against the other participants' display names, not the thread's subject. `sort` takes `name`, the other participant's display name

### Internals

- UPDATE `@webitel/api-services` to 26.12.49

## [0.0.39] - 2026-12-24

### New features

- ADDED `members`, `channel` and `queue` on a thread preview (`ThreadPreview`), as last fetched: `undefined` until fetched; `channel` and `queue` are `null` when the server returned none (an internal thread). `THREAD_PREVIEW_FIELDS` adds `channel` and `queue`. See ADR 9

### Fixes

- FIX `createThreadPreviews` fetches a just created thread, so its preview gets its members, channel and queue without waiting for a reconnect

### Internals

- DOCS `docs/approaches.md` explains the three approaches and which guide serves which; the guides are translated into Ukrainian (`docs/uk`)

## [0.0.38] - 2026-12-22

### Fixes

- FIX a live system message leaves a thread preview's unread count alone, as it already leaves the message shown (DES-729)

## [0.0.37] - 2026-12-22

### Fixes

- FIX `findLeftThread(threadId)` asks `/v1/threads/left` for the thread alone (`ids`) instead of paging through every left thread
- FIX a thread preview shows the last content message (`lastContentMsg`, else a non-system `lastMsg`), never a system one; a live system message keeps the message shown (DES-729). `THREAD_PREVIEW_FIELDS` adds `lastContentMsg`

## [0.0.36] - 2026-12-22

### New features

- ADDED `ChatMessage.failedAfterSeq` — the newest `seq` shown when a message without its own one failed. Set by the timeline, which keeps the message there

### Fixes

- FIX a message that failed to send stays where it failed and newer messages go below it, instead of staying last for good
- FIX the socket opens from a path (`/im/ws`) on the page's host; it rejected with `Invalid URL`. An `http(s)` `baseUrl` opens as `ws(s)`

## [0.0.35] - 2026-12-18

### Fixes

- FIX files upload to storage with `channel=chat`: storage generates links only for chat uploads since WMSG-486, so every document send failed with 403 "failed to generate file link"

## [0.0.34] - 2026-12-18

### New features

- ADDED `membershipId` on a left thread — the caller's membership period the item is: SearchLeft lists one item per period

### Fixes

- FIX a left thread's `id` is the thread (`thread_id`; `id` from a backend that does not send it), not the membership period: `findLeftThread(threadId)` finds it again, and `fetchMessageHistory()` reads the thread's history instead of an empty one

## [0.0.33] - 2026-12-17

### New features

- ADDED `THREAD_PREVIEW_FIELDS` (`id`, `lastMsg`, `unreadCount`, `updatedAt`, `members`) — the `fetchThreads` fields `previews.seed()` reads. Fetch seed pages with `fields: [...THREAD_PREVIEW_FIELDS]`: the server's default answer has no `last_msg`

### Fixes

- FIX `createThreadPreviews`' own re-fetches (a thread first heard of live, all held threads after a reconnect or a return to the tab) ask for `THREAD_PREVIEW_FIELDS`, so a row no longer keeps a stale newest message while its unread count moves on

## [0.0.32] - 2026-12-16

### New features

- ADDED `url` on a sending message's own files: the timeline gives each file a send uploads (`attachments.files`) an object URL (`URL.createObjectURL(file)`) in `images[].url` / `documents[].url`, so a UI previews a sending or failed upload with no file bookkeeping of its own. A file sent by reference has none. Treat a `blob:` URL as safe to load next to `https:`, and read it from the current snapshot only: the timeline revokes it once no message it shows has it — the server's copy replaced the files, `discardUnsent`, an aborted send, a failed retry that was removed, a delete, or `dispose()`. A `failed` send keeps its URLs; a send confirmed before its copy keeps them until the copy comes. The pure update functions make and revoke none. See ADR 13
- ADDED `onUploaded(files)` in a send's upload options (`sendMessage(params, { onUploaded })`, `timeline.send(params, { onUploaded })`, `timeline.retry(id, { onUploaded })`) — called once the files are in storage, before the message goes out, with their storage ids (`{ id, fileName, mimeType, sizeBytes }[]`, in the order given): what sends them again by reference (`attachments.uploaded`). Not called for files sent by reference, nor by the bare `uploadFiles` / `uploadMediaFiles`. One that throws is logged and the send goes on. The send response carries no file ids, so this is where they come from
- ADDED `TimelineAction.Uploaded` (`applyActionResult(state, { action: 'uploaded', sendId, files })`) — gives the unsent message of `sendId` its files' storage ids (`images[].id` / `documents[].id`, by position; nothing changes unless there is one id per file); the timeline applies it from `onUploaded`

### Fixes

- FIX a preview URL never fails a send: where `URL.createObjectURL` is missing or throws (SSR, some test DOMs), the file has no `url` and the send goes on; a revoke that throws is not tried again
- FIX `timeline.retry` of a file send the server confirmed but could not deliver (`MessageStatus` `failed`) before its own copy of the message arrived now sends the same files by reference, with their storage ids. Before, the message still showed the send's local files, without ids, so the retry went out with `uploaded` files that had no `id` and lost its attachments. Rare: the server's copy, which carries the ids, usually comes first

### Internals

- TEST pending files get object URLs and files by reference none; the timeline revokes each URL once — on the server copy, discard, abort, a removed failed retry, delete (including a confirmed send deleted before its copy) and `dispose()` — keeps them on a `failed` send and on a send confirmed before its copy, and still sends when `URL.createObjectURL` is missing or throws
- TEST the timeline retries a confirmed file send that failed before its socket copy with the stored ids and passes the caller's `onUploaded` on; `uploaded` sets the ids on the unsent message and they stay once it is confirmed; `uploaded` with another number of ids than files changes nothing; `sendDocumentMessage` reports the ids before the send goes out (and nothing for files by reference) without putting `onUploaded` in the request, and still sends when `onUploaded` throws; `routeMessageSend` passes `onUploaded` on to a send with files only

## [0.0.31] - 2026-12-16

### Fixes

- FIX a failed `retry` of a message the server could not deliver no longer leaves a second `failed` copy next to it: the attempt is removed, the original stays `failed` and can be retried again, and the retry rejects
- DOCS `send` and `retry`: by the time either rejects, the message is on screen as `failed` (a test pins it), so a UI may clear its draft

## [0.0.30] - 2026-12-16

### New features

- ADDED `canRetryMessage(message)` — `true` exactly when `timeline.retry` accepts the message: `status: 'failed'` and a type the timeline sends (`text`, `image`, `document`, `location`, `contact`; not `interactive`, `system`, `unknown`). It reads the same type list as `retry`'s mapping, so a UI no longer copies the rules. It does not check the owner (the server can fail any member's message and `retry` does not check it): combine it with `getMessageDelivery(…).mine`

### Internals

- REFACTOR `retry`'s mapping (`toRetrySend`) checks the type with the list `canRetryMessage` reads and switches over it exhaustively: a type added to the list without a mapping fails to compile
- TEST `canRetryMessage` for each retryable type, for other types, for a message not `failed` and for a deleted one; it agrees with the mapping for every type and with what `timeline.retry` accepts or rejects

## [0.0.29] - 2026-12-15

### New features

- ADDED `ChatMessage.failure` (`{ code, message? }`) — why a `failed` message failed, set only together with `status: 'failed'`. `code` is a `ChatMessageFailureCode`: `file_too_large`, `file_unavailable`, `unsupported_media`, `recipient_unavailable`, `channel_unavailable` or `send_failed`, the backend's fixed list; an unknown code reads as `send_failed`. `message` is the channel's or server's raw text, for logs and tooltips only. Filled from history (`failures[0].error`), from the live `MessageStatus` `failed` event's `error` (the newest one replaces it), and from a send the timeline sees rejected: HTTP 413 or error id `api.file_too_large` is `file_too_large`; HTTP 422 `api.file_rejected` is `send_failed` with the server's `detail`; anything else is `send_failed`. It goes with `status`: a server copy without failures, a confirmed send, a retry or a discard leaves none. See ADR 12
- ADDED `failure?` on `applyActionResult`'s `sendFailed` result; without it the message's failure is `send_failed`
- ADDED `ChatMessageFailureCode` enum (`FileTooLarge: 'file_too_large'`, …, `SendFailed: 'send_failed'`; also the type of its values) and `ChatMessageFailure` type — re-exported from the package root

### Fixes

- FIX a message the server could not deliver no longer loses `failed` (and its `failure`) to the socket's `ThreadMessage` copy of it, which carries no failures; a history or catch-up copy without failures still clears it, and a socket copy of a send the server never got (by `sendId`) still confirms it
- FIX a deleted message (tombstone) is no longer `failed`, from history with `failures` or after `MessageDeleted` without `replacedBy`: it has neither `status: 'failed'` nor `failure`, so a UI shows no Retry and `timeline.retry` rejects it
- FIX a rejected send's `failure.message` is only ever a string: a 422 `api.file_rejected` body whose `detail` is not a non-empty string leaves it out
- FIX a history copy that reports a message `failed` is no longer ignored when the message shows a newer edit: the edit stays, and the message is `failed` with the copy's `failure`

### Internals

- TEST failure codes from history, from `MessageStatus` `failed` and from a rejected send (413, `api.file_too_large`, 422 `api.file_rejected`, others); unknown codes map to `send_failed`; the failure is cleared on confirm (also past a newer edit), on retry and on discard; an aborted send still leaves nothing; catch-up (`applyUpdates` with `Message` instances) sets and clears it; a socket copy keeps a reported failure; a tombstone has none; a non-string `detail` is left out

## [0.0.28] - 2026-12-14

### New features

- ADDED `TimelineAction.SendAborted` (`'sendAborted'`) for `applyActionResult`: removes the unsent message of a `sendId` (`sending` or `failed`), for a send the caller aborted; a message the server confirmed stays

### Fixes

- FIX `timeline.send` aborted by its `signal` before the send went out no longer leaves the message `failed`, offering to send again what the caller cancelled: it is removed, and the promise still rejects with the abort. The same for an aborted `timeline.retry` of a message the server never got; one the server could not deliver (retried with `retryOf`) stays `failed`, as the server keeps it. A send that failed for another reason, also after an abort (a send already going out is not cancelled), stays `failed`. The abort is told by the error: the signal's `reason` or axios' `CanceledError`
- FIX an upload to `mediaUrl` aborted while its bytes go is closed with `DELETE {mediaUrl}?uploadId=…` (best effort, errors ignored) instead of staying open on the server until it expires. An upload that failed otherwise is left open, as the server can resume it

### Internals

- TEST an aborted timeline send is removed, whether it rejects with the signal's reason or axios' cancel error, an aborted retry removes a message the server never got and keeps one it could not deliver, and one that failed otherwise after an abort stays `failed`; `sendAborted` removes a `sending` or `failed` message but not a confirmed one; `isAbortedBy` tells an abort from other failures; an aborted media upload is closed with `DELETE`, one that failed without an abort is not

## [0.0.27] - 2026-12-13

### New features

- ADDED `isContactCentreMember(member)` and `isInternalThread(members)` — opt-in Webitel workspace rules: an operator (`contact.type` `CONTACT_CENTRE_CONTACT_TYPE`, `'webitel'`, not yet confirmed by the backend) or a bot speaks for the contact centre; a thread whose every member does is internal. See ADR 11
- ADDED `getMessageDelivery(state, message, { rule: 'every-client', thread })` — opt-in: `read` once every client read the message, `delivered` once every client received or read it, `sent` while no client is known. Clients are told apart by `thread.members` and the members `thread.readStates` carry, so a client who left still counts; a client without a read position has not received it, and a member the thread does not know (joined after it was fetched) counts as a client. Without `rule` the status is as before
- ADDED `toMessageOwner({ selfMemberId, members })` — the owner context for `getMessageAuthor` / `getMessageDelivery` with the caller's contact from the thread's members, so a member id from an earlier membership still finds the caller's messages
- ADDED `toReadStates(thread)` — a REST thread's `readStates` list (int64 string seqs) as the record by member id with numbers that `getMessageDelivery` takes, for a history shown without a timeline (a closed chat); `deliveredUpToSeq` is never below `readUpToSeq`
- ADDED `toMemberChange(message, { members })` gives each member its `contact` (for an avatar) besides its `name`: from `members`, else from the message `sender` when the sender is that member (left on their own), never another member's. `ChatSystemMember`, `ChatNamedMember` and `ChatMemberChange` take the contact type as an optional parameter; `ChatNamedContact` type re-exported from the package root
- ADDED `MessageDeliveryOptions`, `MessageOwnerContext`, `ChatDeliveryMember`, `ChatOwnerMember`, `ChatSideMember` types — re-exported from the package root
- ADDED service config option `mediaUrl` (`https://your-host/im/media`, or `/im/media` on `baseUrl`'s host): files of a send are uploaded to the IM gateway's media endpoint, one after another (`POST` opens an upload, `PUT ?uploadId=` sends the bytes), and sent by the ids it returns. It takes a guest's token; `{baseUrl}/storage/file/{key}/upload`, still used without `mediaUrl`, takes a Webitel user's token only
- ADDED `onProgress` and `signal` on sends with files: `sendMessage(params, { sendId?, onProgress?, signal? })`, `messagesService.sendDocumentMessage` / `sendImageMessage` params, and `timeline.send(params, { onProgress?, signal? })` / `timeline.retry(id, { … })`. `onProgress` gets `{ loaded, total }` bytes over all files; `signal` aborts the upload and a send not yet gone out; a send already going out is not cancelled. `MessageUploadOptions`, `MessageUploadProgress` types re-exported from the package root
- ADDED `accountService.issueToken(params, { headers? })` — `POST /v1/auth/token`: a new token from the app's `clientId` and the end user's `identity` (a guest, e.g. a site widget), or from a `refreshToken`. Returns `{ token: { accessToken, expiresIn, refreshToken? }, contact, … }`. Sent without the config's token getter and `X-Webitel-Access`, so the getter can wait for it. `AccountTokenParams`, `AccountTokenOptions` types re-exported from the package root

### Fixes

- FIX `toChatMessage` message types. A message with a `system` part that has its own `type` reads as `type: 'system'` when the message's `type` is missing or unknown (a REST one became `'unknown'`, a socket one kept its value), so `type === 'system'` alone tells a notice apart and `getMessageAuthor` returns `'system'` for it; an empty `system: {}` decides nothing. Any other unknown type reads as `'unknown'` on both wires, a reply's quoted `type` too (the socket kept the raw string)
- FIX `getMessageDelivery`'s `deliveredTo` lists the members who read the message, as documented, even when their delivered position lags behind; `status` is unchanged
- FIX `timeline.markRead()` no longer sends a read the server already has. It sent one after every reload (it ignored the thread's `readStates`) and, after a failed request, again on every call, so a backend that answers a repeated read with an error got a loop of failures. It now sends only for a message past the caller's read position (the thread's `readStates` with `self`, else what the timeline sent), never twice for the same one even after a failure, and moves the caller's own read position after success
- FIX `toChatMessage` dropped `width` / `height` from REST history images, so a client could not reserve an image's box before it loads. `ChatMessageImage` has them as optional pixel sizes; socket images still come without them

### Internals

- TEST media upload (an upload per file, progress over all files, a missing `uploadId`, sizes and names the endpoint leaves out), `mediaUrl` resolution, storage upload progress and signal, a document send through `mediaUrl` by media ids, aborts before and after the upload, an aborted timeline send failing and sent again, upload options routed to sends with files only, and the timeline passing them to the thread
- TEST `issueToken` posts snake_case keys with `identity.metadata` as given, skips the token getter and the config's axios instance, and camelCases the answer
- TEST `markRead` skips what the thread's read states already cover (also a read made on another tab or device, from the socket), reads a newer message once, and does not resend a failed read
- TEST `toChatMessage` reads an unknown socket type and an unknown quoted reply type as `unknown`, and an empty `system` part as no system message

## [0.0.26] - 2026-12-11

### Fixes

- FIX thread list paging: `threadsService.fetchThreads` (`GET /v1/threads`) sends `cursorId` / `cursorValue` as the gateway's dotted `cursor.id` / `cursor.value`. They went out as `cursor_id` / `cursor_value`, which the gateway ignores, so every page came back as the first one

## [0.0.25] - 2026-12-09

### Breaking changes

- CHANGED `ThreadCreated` hands out `ISocketThread`, not `IThread`: the thread as the socket sends it (`createdAt` in Unix ms, `members` as `SocketPeerModel`s, no `lastMsg` / `unreadCount`) with the thread methods. The old type described REST fields the socket never sends, as `ThreadMessage` did before ADR 2. `ISocketThread` and `SocketThreadModel` are exported from the package root
- CHANGED every REST endpoint converts keys only, as the newer ones already did. `fetchThreads` / `fetchThread` responses, message history (also of left threads), `searchLeft`, contacts, members, account, thread variables and the text / document sends no longer case-convert values: `metadata` (a message's, a system message's, a contact's) and `variables` keep their keys as sent (`{ order_id }` stays `order_id`, was `orderId`), and string array items stay as they are (a thread's `tags.items` of `vip_customer` was returned as `vipCustomer`; ids in `ids` / `senderIds` / `subjects` were snake_cased). Read `metadata` keys as the sender wrote them. `fields` names are still converted. `toMemberChange` reads either spelling

### New features

- ADDED `IMessage.edit(body)`, `delete()` and `react(emoji, { sendId? })`, and the service methods `messagesService.editMessage`, `deleteMessages` and `setReaction` — `PATCH /v1/messages/{id}`, `POST /v1/messages/delete` (best-effort: returns `deletedIds` and `skipped`) and `POST /v1/messages/{id}/reaction` (`''` clears the reaction). Socket messages (`ISocketMessage`) carry the same methods
- ADDED `messagesService.markRead(threadId, { id } | { upToSeq })` — `POST /v1/threads/{threadId}/read`
- ADDED `IThread.sendTyping({ previewText?, timeoutMs? })` / `messagesService.sendTyping(threadId, params?)` — `POST /v1/threads/{id}/typing`; real-time only, the indicator lasts `timeoutMs`
- ADDED `IThread.markRead({ id } | { upToSeq })` — reads the thread up to a message or a seq
- ADDED `IMessage.sendInteractiveCallback({ buttonCode, callbackData? })` / `messagesService.sendInteractiveCallback(messageId, params)` — `POST /v1/messages/interactive/{id}/callback`, a press on an interactive message's button; also on `ISocketMessage`
- ADDED `sendContact`, `sendLocation` and `sendInteractive` on `IThread` and `IContact` (`IMessageSender`), and `IThread.sendInternalNote` — contact cards, locations, interactive messages (buttons, lists, CTA) and notes for Webitel users only; service methods `messagesService.sendContactMessage`, `sendLocationMessage`, `sendInteractiveMessage`, `sendInternalNote`. A send's `metadata` keys are sent as given
- ADDED `IMessage.forward(to, { sendId?, sendAs? })` / `messagesService.forwardMessages({ messageIds, to })` — `POST /v1/messages/forward`, copies into a direct chat with `to`; best-effort, see `skipped`. Also on `ISocketMessage`
- ADDED `createUpdatesService(config).fetchUpdates(cursor?)` — `POST /v1/updates`, what changed across the caller's threads since a cursor: `{ cursor, resync, threads }`, with each changed thread as an `IThread` (`dialog`) and its messages as `IMessage`. The catch-up for `onReconnected`, `Resync` and a newer `Connected.updatesCursor`; see `docs/updates.md`
- ADDED `IUpdatesService`, `UpdatesResult`, `UpdatesThreadChanges` types — re-exported from the package root
- ADDED `IThread.addTag(tag)` / `removeTag(tag)` and `threadsService.addTag`, `removeTag`, `removeTagById(tagId)`, `searchTags({ page?, size? })` — `POST /v1/threads/{id}/tags`, `DELETE /v1/threads/{id}/tags/{tag}`, `DELETE /v1/tags/{id}`, `GET /v1/tags`. Tags are the caller's own; names are sent and returned as they are
- ADDED `IThread.snooze()` / `unsnooze()` — until now only on `threadsService`
- ADDED `ThreadTagModel`, `ThreadTagSearchParams`, `ThreadTagSearchResult` types — re-exported from the package root; `docs/threads.md`
- ADDED `threadsService.createThread({ direct: { member } })` — `POST /v1/threads`, returns the new thread as an `IThread`
- ADDED `threadsService.fetchCounters({ types? })` and `fetchUnreadSummary()` — `GET /v1/threads/counters` (`all` / `active` / `snoozed`, each `{ total, unreadChats }`) and `GET /v1/threads/unread`
- ADDED `IThread.setCrmContact(crmContactId)`, `takeOverFromBot()`, `handBackToBot()` and the matching `threadsService` methods — `PUT /v1/threads/{id}/crm_contact` (`''` clears), `POST /v1/threads/{id}/bot/takeover` / `bot/handback`
- ADDED `ThreadCreateParams`, `ThreadCountersParams`, `ThreadCountersResult`, `ThreadUnreadSummary`, `ThreadSetCrmContactResponse` types — re-exported from the package root
- ADDED `IThread.givePreview({ contact, durationMs? })`, `removeFromPreview({ contact })` and `upgradePreviewToFullMember({ contact, role? })` (returns the new `IThreadMember`), and the matching `threadsService` methods — `POST /v1/threads/{id}/preview`, `/preview/remove`, `/preview/upgrade`: time-limited read access for a contact who is not a member
- ADDED `IThreadMember.fetchPermissions()` / `updatePermissions(flags)` and `threadsService.fetchMemberPermissions` / `updateMemberPermissions` — `GET` / `PATCH /v1/threads/{id}/members/{memberId}/permissions`
- ADDED `ThreadGivePreviewParams`, `ThreadGivePreviewResponse`, `ThreadPreviewModel`, `ThreadRemoveFromPreviewParams`, `ThreadUpgradePreviewParams`, `ThreadMemberPermissions`, `ThreadMemberPermissionsUpdate` types — re-exported from the package root
- ADDED `messagesService.searchMessages({ q, threadId?, … })` — `GET /v1/messages/search`, full-text search in one thread or in all of the caller's; hits are `IMessage` with their `threadId`. Cursor params go out as the gateway's dotted `cursor.id` / `cursor.before` / `cursor.around`
- ADDED `IMessage.fetchRevisions()` / `messagesService.fetchMessageRevisions(messageId)` — `GET /v1/messages/{id}/revisions`, the edit and delete history, oldest first; also on `ISocketMessage`
- ADDED `MessageSearchParams`, `MessageRevision` types and the `MessageRevisionAction` enum — re-exported from the package root
- ADDED `onMessage`, `onState` and `onReconnected` return a function that removes the subscriber (they returned nothing); `ChatsSocketUnsubscribe` and `IChatsSocketClient` types — re-exported from the package root
- ADDED `ChatMessage` and `toChatMessage(message, { threadId? })` — one read-only shape for a history (`IMessage`) or socket (`ISocketMessage`) message: times and `seq` as numbers, `type` as a string (REST codes mapped, `unknown` otherwise), `sender` as a peer, plus `reactions`, `deleted` and a client-side `status` (ADR 6)
- ADDED pure timeline updates over `ThreadTimelineState` (`createTimelineState`, `applyHistoryPage`, `applySocketEvent`, `applyUpdates`, `applyActionResult`): one thread's messages and members' read positions, never changed in place, unchanged messages keep their identity. They apply the rules apps had to write themselves: newest edit `version` wins, `replacedBy` removes a retried message (other deletions stay as `deleted` tombstones), the reaction event replaces the whole bar, read positions only move forward, an unsent message is replaced by its server copy by `sendId`, and the caller's own edit / delete / react show from their response (ADR 6)
- ADDED `createThreadTimeline({ thread, socket, pageSize? })` — one thread's messages as `ChatMessage`s kept up to date: `load()` / `loadOlder()` history, the thread's socket events, `send` (shown at once as `sending`, swapped for the server message by `sendId`, or `failed`; `discardUnsent` removes it; a sent message stays), `edit` / `delete` / `react` / `markRead`, and `catchUp()` from the last cursor seen, run by itself on `Resync` and after a reconnect (a full reload when the server says `resync`). `getSnapshot()` / `subscribe()` / `dispose()` follow the external-store contract (React `useSyncExternalStore`, Vue `shallowRef`, Svelte)
- ADDED `createThreadTyping({ thread, socket, timeoutMs?, resendMs? })` — who is typing in a thread (each until their `timeoutMs`, or until their message arrives), and `notifyTyping(previewText?)` that sends `sendTyping` at most once per `resendMs`; `stopTyping()` after the caller sends. Same `getSnapshot` / `subscribe` / `dispose` contract as the timeline
- ADDED `docs/timeline.md`: the thread timeline, typing, React / Vue usage and the update functions; the messages, updates and socket guides point at it
- ADDED `MessageEditParams`, `MessageEditResponse`, `MessageDeleteResponse`, `MessageSetReactionParams`, `MessageSetReactionResponse`, `MessageReadParams`, `MessageReadTarget`, `MessageSendTypingParams`, `MessageInteractiveCallbackParams`, `MessageInteractiveCallbackResponse`, `MessagePeer`, `MessageSendContactParams`, `MessageSendLocationParams`, `MessageSendInteractiveParams`, `MessageSendInternalNoteParams`, `MessageSendRawResponse`, `MessageForwardRequest`, `MessageForwardResponse` types — re-exported from the package root
- ADDED `docs/messages.md`
- ADDED `MessageSendParams`, `MessageSendOptions`, `MessageSendResponse` and `IMessageSender` types — re-exported from the package root, for code that calls `sendMessage` or takes any peer
- ADDED delivery acks: the socket client acks every `ThreadMessage` to the server after its subscribers ran (`{ type: 'ack', event_id }`), so messages reach `delivered` and recipients with the chat open no longer get pushes for them. **On by default**; `ackDelivery: false` turns it off. `socket.ack({ eventId } | { threadId, seq })` confirms fetched messages by hand and returns `false` without an accepted socket. `ChatsSocketAckTarget` type re-exported from the package root. ADR 7
- ADDED `createThreadTimeline` acks its thread's newest `seq` as delivered after every load and catch-up (again on `Connected` if the socket was not accepted yet); its `socket` option now also needs `ack`
- ADDED `timeline.answerInteractive(messageId, { buttonCode, callbackData? })` (the press on a button, through `messagesService.sendInteractiveCallback`) and `applyActionResult` `answerInteractive`; `ChatMessageInteractiveAnswer` type re-exported from the package root
- ADDED `TimelineAction`: the names of `applyActionResult`'s actions (`TimelineAction.Edit`, `.AnswerInteractive`, …), as `ChatsSocketMessage` names the events `applySocketEvent` takes; the string values still work
- ADDED `MessageSendParams.replyToMessageId` and `retryOf` — `sendMessage` (text, documents, images) can reply and retry a message the server could not deliver; `sendContact` / `sendLocation` already took them
- ADDED files by reference: `attachments: { type, uploaded: [{ id, fileName?, mimeType?, sizeBytes? }] }` sends files already in storage without uploading them again. `MessageSendFiles` and `MessageUploadedFile` types re-exported from the package root
- ADDED `timeline.sendLocation(params)` and `sendContact(params)`, shown at once like `send`; replies (`send({ replyToMessageId })`) show quoting the message on screen
- ADDED `timeline.retry(id)` for a `failed` message: one the server never got is sent again as it was, files included; one the server could not deliver is sent with `retryOf`, files by reference, and replaced by the server (`replacedBy`)
- CHANGED `timeline.discardUnsent(id)` removes only messages the server never got (still under their `sendId`); a message the server has stays, to retry, even one that failed before its `seq` arrived
- ADDED `toMemberChange(message)` and `ChatSystemMessageType` — reads the `system` message im-thread-service writes for a join, leave or transfer (`member_added`, `member_removed`, `transferred`) as `{ type, member, from? }`; with the thread's `members` (`toMemberChange(message, { members })`) each member also has its `name`, for "Ann joined". `ChatMemberChange` / `ChatSystemMember` / `ChatNamedMember` types re-exported from the package root
- ADDED `createTypingTracker({ socket })` — who is typing in every thread from one socket subscription (`getSnapshot().byThread`, `getThread(id)`), for "typing…" in a thread list. `createThreadTyping({ thread, tracker })` reads from it instead of subscribing itself; `{ thread, socket }` works as before. `ITypingTracker`, `TypingTrackerOptions`, `TypingTrackerSnapshot` types re-exported from the package root
- ADDED `followPageVisibility` socket option, on by default — when the tab becomes visible again (`visibilitychange`), a pending retry runs at once instead of waiting out the backoff (up to 30s, longer with hidden tabs' throttled timers). A connected socket is left alone
- ADDED `getMessageDelivery(snapshot, message)` — `{ mine, status, readBy, deliveredTo }` with `status` `sending` / `failed` / `sent` / `delivered` / `read`, from the timeline's read states, the sender and the caller left out. `createThreadTimeline({ self })` takes the caller's contact (`getAccount().contact`) and finds their member (`snapshot.selfMemberId`) by contact id or `sub` + `iss`. `MessageDelivery`, `MessageDeliveryStatus`, `ThreadTimelineSelf` types re-exported from the package root
- CHANGED `ChatMessage.interactive` is typed as the gateway's `Interactive` (`ChatMessageInteractive`: `markup.rows[].buttons[]`, `listReply`, `placement`, `singleUse`) instead of `Record<string, unknown>`; history and socket give the same shape
- ADDED `createThreadPreviews({ socket, self?, threadsService?, counters?, sort? })` — each thread's row in a thread list from one socket subscription: `getThread(id)` → `{ lastMessage, unreadCount, updatedAt }` (the same object until that thread changes), `getSnapshot().order` (thread ids, newest message first or by `sort`; the same array until the order changes) and `getSnapshot().counters`. `seed(threads)` takes `fetchThreads` pages; live messages move a row and count unread (not the caller's own), edits and deletions of the newest message show, the caller's reads clear it (`applyRead`, local only, or `MessageStatus` `read` from the caller with its `unreadCount`), `ThreadCreated` adds and the caller's `MemberLeft` removes a thread. Only what the socket cannot tell is re-fetched through `threadsService`, debounced: threads first heard of live, reads up to the middle, every held thread after a reconnect or a return to the tab, and the counters when a thread became unread or read, was added or left. `compareByLastMessage` (the default order) exported; `IThreadPreviews`, `ThreadPreview`, `ThreadPreviewsOptions`, `ThreadPreviewsSnapshot`, `ThreadPreviewsSort` types re-exported from the package root
- ADDED `createThreadTimeline` option `previews`: its `markRead()` calls the thread previews' `applyRead`, so the list's unread count drops at once
- ADDED `socket.getConnection()` / `onConnectionChange(callback)` — the connection in one object: `{ status, authenticated, reconnecting, attempt, nextRetryAt? }`, a new object only when a field changes. Tells "connecting", "signing in" (`connected`, not yet `authenticated`), "reconnecting in 8 s" (`nextRetryAt`) and a manual `disconnect()` apart without tracking the state history. `ChatsSocketConnection` type re-exported from the package root
- ADDED `getMessageAuthor(snapshot, message)` — `system` / `self` / `bot` / `member`: who a bubble is from, from a timeline snapshot, or `{ selfMemberId }` / `{ self }` (the caller's contact). `getMessageDelivery` takes `self` too; both share one "mine" rule with the thread previews. Neutral names: an app maps them to its own (a widget's client / operator). `MessageAuthor` type re-exported from the package root
- ADDED `MessageSendTextParams`, `MessageSendDocumentParams`, `MessageSendImageParams`, their `…RawResponse` types and `MessageSendAttachments` — re-exported from the package root, for apps that wrap `messagesService.sendTextMessage` / `sendDocumentMessage` / `sendImageMessage` or build `sendMessage` attachments

### Fixes

- FIX a socket subscriber that throws no longer keeps the next `onMessage` / `onState` subscribers of the same event from running. They were skipped, so one app handler's bug could stop the timeline, thread previews or typing from seeing the event
- FIX `applyHistoryPage` with `replace` (the timeline's `load()`, reloads after `Resync`) keeps messages shown since the page was requested: a live message that arrived while the page loaded was dropped until the next reload. Pass the new `shownWhenRequested` option (`state.messages` at request time) from your own store; without it only unsent messages are kept, as before
- FIX `createThreadPreviews` orders a thread from `ThreadCreated` by its creation time (it sorted last), and leaves a thread already shown by a live message as it is
- FIX the timeline shows who read what right after a reload: it starts from the thread's `readStates` (`fetchThreads` / `fetchThread`) instead of waiting for the next `MessageStatus`. A read position also counts as delivered when REST sends no `deliveredUpToSeq`. New `applyReadStates(state, readStates)` for your own store
- FIX `ChatMessage` documents and images from history carry the storage file id (`fileId`), as the socket does; they carried the gateway's document id, so the same file had different ids on the two wires
- FIX a history message with delivery `failures` is `status: 'failed'`, as after a live `MessageStatus` `failed`, so it can be retried after a reload
- FIX `ChatMessage.editedAt` from history is set only for an edited message. REST sends the last update time on every message, so every history message looked edited; the SDK now keeps it only when `revisionCount` counts an edit (beyond a deletion). A socket `editedAt` of `0` or not after `createdAt` is dropped too
- FIX `ChatMessage.replyTo` keeps the quoted message's `sender` (with `contact.name`), `type`, `createdAt`, `attachmentKind` and `attachmentName`; only `senderId` was kept
- FIX the pressed button of an interactive message is no longer lost: `ChatMessage.interactiveAnswer` (`{ buttonCode, callbackData?, reactedAt?, reactedBy? }`) comes from history's `reactedMetadata`, the `InteractiveCallback` event (now applied by `applySocketEvent` and the timeline) and the caller's own press
- FIX docs and type comments named the updates endpoint `GET /v1/updates`; it is `POST /v1/updates`
- FIX `IMessage.markRead()` (also on `ISocketMessage`) marks the thread read up to the message instead of throwing `Method not implemented`. It rejects when the message has no `threadId`
- FIX message history paging: `IThread.fetchMessageHistory()` / `messagesService.fetchMessageHistory` (`GET /v1/{threadId}/messages`) and `ILeftThread.fetchMessageHistory()` / `messagesService.fetchLeftThreadMessageHistory` (`GET /v1/threads/{threadId}/left_threads/messages`) send `cursorId` / `cursorBefore` / `cursorAround` as the gateway's dotted `cursor.id` / `cursor.before` / `cursor.around`. They went out as `cursor_id` / `cursor_before` / `cursor_around`, which the gateway ignores, so every page came back as the first one
- FIX `IChatsSocketClient` lists `connectionState`, and its `disconnect()` returns `Promise<void>`, as the client always did; the `reconnect` option's doc comment is on `reconnect` again
- FIX `fetchThreads` sends its params' values as given: a camelCase tag name in `tags` / `excludeTags` (or an id in `ids` / `contactIds`) was snake_cased (`vipCustomer` → `vip_customer`) and matched nothing. Keys are still converted, and `fields` names too
- FIX the published types work without `@webitel/api-services` installed: `dist/index.d.ts` is one bundled file with the api-services models the SDK's types use (`ThreadModel`, `MessageModel`, `UpdatesResult`, …) inlined. The per-file `.d.ts` imported `@webitel/api-services/gen/models`, a package the SDK does not depend on, so apps got `Cannot find module` errors or `any` types (`IThread` lost the fields it takes from `ThreadModel`)
- FIX `axios`, `mitt`, `lodash-es` and `qs-esm` are imported from the app's own `node_modules` instead of bundled into `dist/index.js`: apps got a second copy of each next to the one installed as the SDK's dependency. `dist/index.js` 185 kB → 68 kB (gzip 54 kB → 18 kB). `lodash-es` is imported by file (`lodash-es/isEqual.js`), so the build also loads in plain Node. `axios` is a caret range (`^1.21.1`, was exactly `1.21.1`), so npm can share one copy with the app's own `axios`

### Internals

- CHANGED endpoints added from here on convert keys only between camelCase and snake_case (`camelToSnakeKeys` / `snakeToCamelKeys` in `src/modules/shared`): ids and other strings in arrays stay as sent. Existing endpoints keep the api-services defaults
- Build: `vite.config.ts` externalizes `dependencies` and `peerDependencies` and rolls the types up with API Extractor (`rollupTypes`, `bundledPackages: ['@webitel/api-services']`); `tsconfig.build.json` maps `@webitel/api-services/gen/models` to the package's prebuilt `.d.ts`, since API Extractor cannot inline its `.ts` sources. The api-services runtime code the SDK uses (transformers, case converters) stays bundled: the package is a devDependency and exports only TypeScript sources. Removed the unused `tsup.config.ts`. ADR 10 (`docs/adr/0010-package-build-externals-and-bundled-types.md`) records why
- `examples/vue`: the open thread runs on `createThreadTimeline` and `createThreadTyping`. The demo's own event handling, edit versions, catch-up cursor and typing timers are gone (`use-active-chat.ts` 409 → 236 lines); messages are `ChatMessage`s with reactions, tombstones, `sending` / `failed` status and "Load older messages"
- `examples/vue`: interactive buttons read from the typed `ChatMessage.interactive`; the demo's own `InteractiveMarkup` type is gone
- `examples/vue`: ✓ / ✓✓ on the caller's messages from `getMessageDelivery`, with the account's contact as the timeline's `self`
- `examples/vue`: "Ann is typing…" in the thread list from one `createTypingTracker`, which the open thread's typing reads too
- `examples/vue`: reply from a message's menu (quoted with the sender's name), retry a failed message ("not sent" or "not delivered"), send a location or a contact card, the pressed interactive button highlighted, "edited" only on edited messages, and "Ann joined / left" rows from system messages
- `examples/vue`: edit, delete and react from a message's hover menu, interactive callback buttons, typing sent while composing (at most every 4s), the open thread marked read, and `fetchUpdates` on `Resync` / `onReconnected` instead of reloading history. Also fixes the example's type errors when adding a member
- `examples/vue`: the header reads `getConnection()` ("Signing in…", "Reconnecting in 4 s"), and a drop keeps the chat on screen instead of returning to the connect form
- DOCS `docs/socket.md` points at the sending-side methods
- DOCS README: install, a quick start through configs, socket, threads and the timeline, and a table of the guides. New `docs/setup.md`: configs and tokens, entities vs services, data shapes (casing, int64 strings vs socket numbers), paging, errors, account and contacts. `docs/threads.md`: listing, members and transfer, variables, left threads. `docs/messages.md`: sending text and files, history paging. New `docs/overview.md`: how the parts fit, which to use per kind of app, and the overlapping tools compared. `examples/README.md` points at the guides instead of repeating them; `examples/vue/README.md` describes the current demo and how to run it on the local build
- TEST shared helpers: `testServiceConfig` / `mockAxios` for REST suites, `createFakeSocketClient` for code that subscribes to the socket, and timeline `peer` / `socketMessage` fixtures; `restoreMocks` in `vitest.config.ts` replaces each suite's `afterEach(vi.restoreAllMocks)`
- TEST both history fetches send the cursor as dotted `cursor.*` params
- TEST typing: expiry per member and refresh, ended by the member's message, other threads ignored, throttled sends, `dispose`
- TEST the timeline loads and pages history, applies its thread's events only, sends optimistically (echo first or response first, failure, discard), acts through the API, marks read once, catches up from the last cursor (not `Connected`'s) or reloads on `resync`, and stops listening on `dispose`
- TEST one test per timeline rule: ordering and merging of history pages, socket events (edit versions, tombstones, `replacedBy`, whole-bar reactions, read positions, failed status), own actions (edit, delete, react, send / sent / failed) and `fetchUpdates` changes; other threads are ignored
- TEST the same message from history and from the socket becomes the same `ChatMessage`; REST type codes, attachments, reactions and deletion map; a missing `threadId` is filled in
- DOCS `docs/socket.md` "The connection in one object"
- TEST connection info: idle → connecting → connected → authenticated, a drop reported as reconnecting with the next retry time until answered, none after `disconnect()` or with `reconnect: false`, a throwing subscriber; `RetryScheduler.nextAt`
- DOCS `docs/timeline.md` "Who wrote a message"
- `examples/vue`: bubbles take their system row, "You" and a bot badge from `getMessageAuthor`
- TEST `getMessageAuthor`: the caller, a bot, another member, a system message whoever its sender, this client's unsent message without the caller's member id, the caller matched by contact
- TEST an unsubscribed `onMessage` / `onState` / `onReconnected` subscriber is not called again, and the others still are
- TEST search sends dotted cursor params and wraps hits as messages with their metadata as sent; revisions come back oldest first, `[]` for a message that never changed
- TEST previews (give, remove, upgrade to an `IThreadMember`, reject an upgrade without a member) and member permissions (fetch; update as query params with no body) hit their endpoints
- TEST creating a thread (and rejecting a response without one), counters, unread summary, CRM contact and bot handover hit their endpoints; a created thread keeps its variables as sent
- TEST tags: add, remove by name (URL-encoded) and by id, and search hit their endpoints with tag names as sent; a thread snoozes and tags itself
- TEST `fetchUpdates` posts the cursor, wraps threads and messages (messages get the thread's `threadId`), keeps tag names, variables and message metadata as sent, and reads missing lists as empty
- TEST contact, location, interactive, internal note and forward hit their endpoints from the service, from a thread and a contact as the peer, and from a message; `metadata` keys stay as given
- TEST typing, thread read and interactive callbacks hit their endpoints with snake_case bodies, from the service and from `Thread` / `Message`
- TEST edit, delete, react and read hit their endpoints with snake_case bodies, keep ids as sent and camelCase the responses; the `Message` methods act on their own id and thread
- TEST thread previews: seeding from fetched threads, live messages (unread, the caller's own, repeats and older ones), reads here and elsewhere, edits and deletions of the newest message, threads first heard of live, counters re-fetched only when a thread's unread state changes, list order (default and `sort`, kept while unchanged), reconnect, created and left threads, dispose; the timeline tells the previews it read
- DOCS `docs/timeline.md` "Thread previews"; `docs/overview.md` thread list; ADR 9: thread previews follow the socket and re-fetch only what no event carries
- TEST the socket acks a `ThreadMessage` by envelope id after its subscribers, not other events, frames without an id, with `ackDelivery: false` or after a subscriber disconnected; `ack()` frames and `false` without an accepted socket; the timeline acks fetched history and catch-up once, and retries on `Connected`
- DOCS `docs/socket.md` "Delivery acknowledgements"; ADR 7
- TEST interactive buttons have the same typed shape from history and from a socket frame
- TEST `getMessageDelivery` from other members' read states (caller and sender left out), unsent messages; the timeline finds the caller by contact id or `sub` + `iss`
- DOCS ADR 8: a message's delivery status is derived from the read positions, not stored on the message
- TEST the timeline starts from the thread's read states and moves them forward; `applyReadStates` by member id, forward only, read implies delivered
- TEST the integration test for a retry's token waits for the server to receive it: `connected` is set on open, before the token goes out, so it failed now and then
- TEST a pending retry runs when the page becomes visible; not while hidden, not for a connected socket, not with the option off or after `disconnect()`
- TEST the typing tracker: every thread with its own expiry, a member's message ends their typing in that thread only, a thread's array kept while others change, a thread store fed from it without its own subscription, `dispose`
- TEST `toMemberChange` reads joins, leaves and transfers from wire and camelCased metadata keys, names members from the thread's members, and ignores other messages
- TEST replies and retries reach every send; files by reference are not uploaded; the timeline shows replies, locations and contact cards at once, retries a never-sent message as it was and a server-failed one with `retryOf` (kept until `replacedBy`), and `discardUnsent` keeps a message the server has
- TEST REST `editedAt` by revisions (never changed, deleted only, edited then deleted), socket `editedAt` of `0`; `interactiveAnswer` from `reactedMetadata`, the event and the caller's response (the event's `reactedBy` survives a later response); `replyTo` sender from both wires
- DOCS every guide and ADR checked against the code: key conversion of older endpoints, connection states and `onReconnected`, what `ackDelivery: false` leaves to the timeline, `sent` status, `catchUp` / `retry` / `delete` edge cases, typing options, left-thread history, revision actions, the first `fetchUpdates` cursor; ADR statuses and text updated to the current code; unreleased CHANGELOG lines moved out of 0.0.24
- TEST `fetchThreads` keeps tag names and ids as given, converting only keys and `fields` names
- TEST every older endpoint keeps `metadata`, `variables`, ids and tag names as sent and converts only keys and `fields` names: threads, history, left threads, text send, contacts, account, members, variables

## [0.0.24] - 2026-12-01

### Breaking changes

- CHANGED `ChatsSocketMessage.ThreadMessage` hands out an `ISocketMessage` instead of an `IMessage`: it always carried the socket's shape (`createdAt` / `editedAt` as Unix ms numbers, `type` as `text` / `image` / …, `sender` as a peer), which the REST `IMessage` type hid. History still returns `IMessage`
- CHANGED `@webitel/api-services` moves from 0.1.x to 26.12.x, and `axios` from 1.13.6 to 1.21.1 (its new peer floor is 1.15.2; still pinned to an exact version). The generated models behind `MessageModel`, `ThreadModel`, `ThreadVariablesModel` and the rest follow the current gateway schema: mostly new optional fields, but some types changed, e.g. a thread variable's `value` is now `unknown`
- CHANGED images (`MessageAttachmentType.Images`, `messagesService.sendImageMessage`) are sent through `POST /v1/messages/document`, each keeping its image mime type: the gateway no longer has `POST /v1/messages/image` (removed in webitel/protos 689f1fc5). The message is stored as a `document` message

### New features

- ADDED `ISocketMessage` type — re-exported from the package root
- ADDED socket events the server already pushes (AsyncAPI 1.1.0, delivery service as of 2026-11-18), each with a typed payload re-exported from the package root:
  - `ChatsSocketMessage.Resync` — `SocketResyncEventPayload`: live events for this connection were dropped; catch up via `GET /v1/updates` from `cursor` (or your saved cursor when it is missing)
  - `ChatsSocketMessage.MessageEdited` — `SocketMessageEditedEventPayload`: match the message by `id` and replace its content; ignore a `version` older than the one you applied
  - `ChatsSocketMessage.MessageDeleted` — `SocketMessageDeletedEventPayload`: match the message by `id` and remove it; with `replacedBy` it was a failed message replaced by its retry, so drop the bubble without a tombstone
  - `ChatsSocketMessage.MessageStatus` — `SocketMessageStatusEventPayload`: `delivered` / `read` up to `upToSeq`, or `failed` for `messageId`
  - `ChatsSocketMessage.MessageReaction` — `SocketMessageReactionEventPayload`: the message's whole reaction bar after the change (`[]` when none are left)
  - `ChatsSocketMessage.Typing` — `SocketTypingEventPayload`: hide the indicator after `timeoutMs`
  - `ChatsSocketMessage.InteractiveCallback` — `SocketInteractiveCallbackEventPayload`: a participant pressed an interactive button (`interactive_callback_event`; `reactedBy` / `receiver` are peers, `reactedAt` is Unix ms)
  - `ChatsSocketMessage.VariableSet` / `VariableFlush` — `SocketVariablesEventPayload`: variable names are kept as sent (not camelCased); the server does not say which thread
- ADDED `updatesCursor` to the `Connected`, `MemberAdded` and `MemberLeft` payloads, and `action` (`joined` / `left`) to the member payloads
- ADDED `SocketPeerModel`, `SocketPeerRole`, `SocketContactModel`, `SocketMessageType`, `SocketMessageReactionAggregate`, `SocketThreadVariable` types — re-exported from the package root

### Fixes

- FIX `message_edited_event`, `message_deleted_event`, `message_status_event`, `message_reaction_event`, `typing_event`, `resync_event`, `interactive_callback_event`, `variable_set_event` and `variable_flush_event` from the server no longer reach subscribers as an `Error` message
- FIX strings in socket arrays are no longer camelCased: a thread tag `vip_customer` arrived in `ThreadTagsChanged` as `vipCustomer`
- FIX `SocketMessageModel` / `SocketThreadModel` describe what the server sends: `sender` and `members` are peers (`{ id, contact, role }`, `role` as `ROLE_MEMBER`, `ROLE_ADMIN`…), `to` is a list, and the message carries its attachments, reply, forward origin, `seq` and `updatesCursor`

### Internals

- REFACTOR `processSocketEventPayload` finds the event by the `ChatsSocketMessage` values (they are the camelCased payload keys) instead of an `if` per event and a `switch` to read its payload. An unknown event still throws, and reaches subscribers as an `Error` message
- CHANGED the socket's wire payload type `EventPayload` is derived from `ChatsSocketClientEventPayloadMap`, overriding only the shapes that differ on the wire
- CHANGED `ThreadSearchParams`, `LeftThreadSearchParams`, `LeftThreadSearchRawResult` and `LeftThreadQueue` are the generated types now; the SDK's stopgap declarations from 0.0.21–0.0.23 are gone
- FIX `MessageSendDocumentParams` leaves out the request's `documents` (it omitted `document`, which the request never had), so a caller cannot pass raw documents next to `files`
- REMOVED the internal `Messages.api.sendImageMessage` and the `MessageSendImageRequest` type
- TEST an image send uploads the files and posts them to the document endpoint with their image mime type
- CHANGED socket frames are camelCased by `camelizeSocketPayload`, which configures the `@webitel/api-services` `snakeToCamel` transformer with its 26.12.41 options (`convertArrayValues: false`, `stopPaths`, `strictSegments`): keys only, every segment (string values stay as sent, also in arrays), except variable names and values in variable events, which stay as sent (each entry's `set_by` / `set_at` are camelCased)
- TEST every new event maps to its name and payload, variable names survive the wire transform (and a `variables` key anywhere else is still camelCased), tags keep their underscores, and omitted `variables` read as `{}`
- DOCS `docs/socket.md` lists every socket event with its payload, what it means and how to handle it
- `examples/vue`: the demo follows message edits, deletes, reactions, typing and variable events

## [0.0.23] - 2026-10-30

### New features

- ADDED `ILeftThread.queue` — the queue the caller received a left thread through (`{ id?, name? }`), as `GET /v1/threads/left` now returns it; unset when the backend does not know it

## [0.0.22] - 2026-10-23

### New features

- ADDED `threadsService.searchLeft(params?)` — `GET /v1/threads/left`, the threads the caller has left, as read-only `ILeftThread`. They can read history but cannot send, manage members, transfer or set variables; their `members` are plain data
- ADDED `threadsService.findLeftThread(threadId)` — pages `/v1/threads/left` (100 per page) until it finds the thread; `null` when the caller never left it. An empty page ends the search even if the backend still says there is a next one
- ADDED `ILeftThread.fetchMessageHistory(params?)` / `messagesService.fetchLeftThreadMessageHistory(threadId, params?)` — `GET /v1/threads/{id}/left_threads/messages`, the messages of the caller's closed membership periods only
- ADDED `createLeftThread`, `ILeftThread`, `LeftThreadSearchParams` and `LeftThreadSearchResult` — re-exported from the package root

### Internals

- CHANGED `LeftThreadSearchParams` and the raw search result are declared in the SDK: `@webitel/api-services` on this line has no generated `/threads/left` types. Swap them for the generated ones once it moves, as with `tags` / `excludeTags` in 0.0.21
- REFACTOR `instantiateMessages` is exported from `fetchMessageHistory` and reused by `fetchLeftThreadMessageHistory`
- TEST `searchLeft` sends `page` / `size` to `GET /v1/threads/left` and returns threads without action methods; `findLeftThread` pages until it finds the thread, returns `null` when the pages run out and stops on an empty page; `fetchLeftThreadMessageHistory` hits `GET /v1/threads/{id}/left_threads/messages` with snake_case params, wraps items in `Message` instances and normalises missing items to an empty list

## [0.0.21] - 2026-10-22

### New features

- ADDED `threadsService.snooze(threadId)` / `unsnooze(threadId)` — `POST` / `DELETE /v1/threads/{id}/snooze`. Snoozing is the caller's own `snoozed` tag; the backend clears it when anyone but the caller writes to the thread, or when the caller leaves it. Both succeed when there is nothing to change
- ADDED `ThreadSearchParams.tags` / `excludeTags` — filter `fetchThreads` on the caller's tags, e.g. `{ tags: [ThreadTag.Snoozed] }`
- ADDED `ThreadTag` enum (`Snoozed`), re-exported from the package root
- ADDED `ChatsSocketMessage.ThreadTagsChanged` socket event — `{ threadId, tags, updatesCursor }`, sent to the tag owner only; `tags` is the full current set (never missing: an empty list arrives as `[]`)
- ADDED `SocketThreadTagsChangedEventPayload` type — re-exported from the package root

### Fixes

- FIX `thread_tags_changed_event` from the server no longer reaches subscribers as an `Error` message ("SDK failed to parse incoming socket event")

### Internals

- REFACTOR snooze lives in its own `threads/modules/tags` module (`ThreadTags.api`, `snooze` / `unsnooze` utils, `ThreadTag` enum), the way `members` and `variables` do
- CHANGED `ThreadSearchParams` is now the generated `ThreadManagementSearchParams` plus `tags` / `excludeTags`, declared in the SDK: `@webitel/api-services` has them only on its 26.8 line, which needs an `axios ^1.15.2` peer this package does not take yet. Drop the two fields once it moves
- CHANGED the socket's wire payload types `threadTagsChangedEvent.tags` as optional (protobuf JSON leaves out an empty list); `processSocketEventPayload` fills it with `[]` before subscribers see it
- TEST `GET /v1/threads` sends `tags` / `exclude_tags` in snake_case, `snooze` / `unsnooze` hit `POST` / `DELETE /v1/threads/{id}/snooze`, and the tags-changed event maps with and without `tags`

## [0.0.20] - 2026-10-06

### Breaking changes

- CHANGED the chats socket now reconnects by itself after a drop (on by default). If your app reconnects on `ChatsSocketConnectionStatus.Disconnected` / `Error`, remove that loop or pass `reconnect: false` to `createChatsSocketClient`
- CHANGED a `connect()` that fails still rejects, but the client keeps retrying in the background. If your app gives up on a failed `connect()` (login form, "server unavailable" screen), call `disconnect()` or pass `reconnect: false`
- CHANGED calling `connect()` while an earlier `connect()` is still pending rejects the earlier call with `socket connect superseded` (both used to resolve, and the first socket leaked)
- CHANGED `connect()` against a server that opens the socket but never sends `connectedEvent` now rejects after 10s with `socket connect timed out` (it used to hang forever). Raise `connectTimeout` for slow networks or slow token refreshes, or pass `0` to turn it off
- CHANGED an exception thrown by an `onMessage` subscriber is logged with `console.error` instead of being reported as an `Error` message ("SDK failed to parse incoming socket event"); exceptions from `onState` subscribers are logged too instead of breaking the connect attempt

### New features

- ADDED automatic reconnect in `ChatsSocketClient`: retry after 1s, doubling up to 30s, reset once the server answers, no give-up — also after a failed first `connect()`. Only `disconnect()` stops it (until the next `connect()` / `reconnect()`)
- ADDED `createChatsSocketClient({ reconnect })` — `false`, or `{ initialDelay, maxDelay }` to tune the backoff; a delay that is not a positive number falls back to its default
- ADDED `createChatsSocketClient({ connectTimeout })` — an attempt the server has not answered with `connectedEvent` within it (default 10s, including resolving an `accessToken` getter) fails and is retried; `0` or `Infinity` turns it off
- ADDED `ChatsSocketClient.onReconnected(callback)` — fires with `{ attempt }` each time the server answers again after a drop, and after every answered `reconnect()`; never for `connect()`. A throwing subscriber is logged and does not affect the others
- ADDED `ChatsSocketClient.reconnect()` — connects again right away, cancelling a pending retry (used to throw `Not implemented`)
- ADDED `createChatsSocketClient({ followBrowserNetwork: true })` — opt-in: the browser's `offline` event drops the socket right away (the TCP stack often notices late; a pending `connect()` / `reconnect()` rejects with `browser went offline`), and `online` runs a pending retry immediately with the backoff started over. Listeners stay until `disconnect()`
- ADDED `ChatsSocketClientOptions` / `ChatsSocketReconnectedPayload` types — re-exported from the package root

### Fixes

- FIX socket now honours an `accessToken` getter (sync or async), resolved on every connect — a getter used to be sent as an empty value. A getter that throws or rejects fails the attempt (`connect()` rejects with its error) and is retried
- FIX calling `connect()` again closes the previous socket instead of leaking it; state goes `connected` → `connecting` without a `disconnected` in between
- FIX connection state is reported after the client's own bookkeeping, so a state subscriber may call `connect()` / `disconnect()` safely

### Internals

- REFACTOR `ChatsSocketClient` split by feature: retry backoff in `socket/modules/reconnect` (`RetryScheduler`, `toRetryPolicy`), browser offline/online listening in `socket/modules/browserNetwork` (`BrowserNetworkWatcher`), `toConnectTimeout` / `notifySafely` in `socket/utils`; client tests split by topic with shared helpers
- TEST integration tests run `ChatsSocketClient` against a real local WebSocket server (Node's built-in `WebSocket` + `ws`, real timers): server restart, clean close, silent server, token rotation, `disconnect()`
- BUILD the published `dist` no longer ships `.d.ts` files for the SDK's own tests

## [0.0.19] - 2026-05-20

### Fixes

- FIX `Thread.variables` conversion from `snake_case` to `camelCase`

## [0.0.18] - 2026-05-18

### New features

- ADDED `Thread.transfer(params)` / `createThreadsService().transfer(threadId, params)` — adds a contact to the thread and removes the caller in a single operation (`POST /v1/threads/{threadId}/transfer`); body shape mirrors `addMember` (`{ contact, role }`)
- ADDED `ThreadTransferParams` / `ThreadTransferResponse` types — re-exported from the package root

### Internals

- REFACTOR `Threads.api.getThread`: switched from the `GET /v1/threads?ids[]=` workaround to the dedicated `GET /v1/threads/{id}` endpoint now exposed by `@webitel/api-services`; dropped the manual not-found error (server returns 404)

## [0.0.17] - 2026-05-18

### Fixes

- FIX **skipped** `snakeToCamel` transform on `variables` key in thread variables API responses

## [0.0.16] - 2026-05-18

### New features

- ADDED `ChatsSocketMessage.MemberAdded` / `MemberLeft` socket events — fired to the affected user only when they are added to or removed from a thread; other participants receive a regular `messageEvent` instead
- ADDED `SocketMemberAddedEventPayload` / `SocketMemberLeftEventPayload` types — re-exported from the package root so consumers can type their handlers without redeclaring the payload shape

### Internals

- REFACTOR removed `src/gen/ws/` codegen output and the `gen:ws` npm script; replaced with a single hand-written `EventPayload` interface in `src/modules/socket/types/WsEventPayload.types.ts` that reuses existing `SocketMessageModel`, `SocketThreadModel`, and `ChatsSocketClientEventPayloadMap` shapes
- `examples/vue`: added a global, floating `MyMembershipEvents` panel to surface the new socket events
- CHORE added empty `typecheck:ci` command and synced biome / unit-test script names in `package.json`

## [0.0.15] - 2026-04-24

### New features

- ADDED `Thread.locateVariables()` / `createThreadsService().locateVariables(threadId)` — fetch all variables for a thread (`GET /v1/threads/{id}/variables`)
- ADDED `Thread.setVariables(params)` / `createThreadsService().setVariables(threadId, params)` — set or update thread variables; existing keys are overwritten (`POST /v1/threads/{id}/variables`)
- ADDED `Thread.flushVariables(params)` / `createThreadsService().flushVariables(threadId, params)` — remove variables by key(s); empty `keys` removes all (`DELETE /v1/threads/{id}/variables/flush`)
- ADDED `createThreadsService().searchVariables(params?)` — search variables across multiple threads with pagination (`GET /v1/variables`)
- ADDED types `ThreadVariablesModel`, `ThreadVariablesResponse`, `ThreadSetVariablesParams`, `ThreadFlushVariablesParams`, `ThreadSearchVariablesParams`, `ThreadSearchVariablesResponse` — re-exported from package root

### Fixes

- FIX `ServiceConfig`: `qs.stringify` now uses `arrayFormat: 'repeat'` — array query params (e.g. `threadIds`) serialize correctly

### Internals

- variable management isolated into `threads/modules/variables` (own API, types, utils) — mirrors `threads/modules/members` pattern

## [0.0.14] - 2026-04-23

### Breaking changes

- RENAMED `useThreadsService` → `createThreadsService`, `useMessagesService` → `createMessagesService`, `useContactsService` → `createContactsService`, `useAccountService` → `createAccountService` — `use*` prefix implied Vue composable semantics; these are plain factory functions

### Internals

- REFACTOR extracted `routeMessageSend` util — eliminates duplicate `sendMessage` switch logic between `Thread` and `Contact`
- REFACTOR API service factories now have explicit return-type interfaces (`IThreadsApiService`, `IMessagesApiService`, `IContactsApiService`, `IThreadMembersApiService`)
- REFACTOR `vue` moved from `dependencies` to optional `peerDependencies` — non-Vue consumers no longer bundle Vue unnecessarily
- FIX socket `onmessage` now wrapped in try/catch — parse errors emit typed `ChatsSocketMessage.Error` event instead of crashing the handler
- FIX exhaustiveness guards added to `processSocketEventPayload` switch statements (`default: never`)
- FIX removed double-default `params ?? {}` in service methods — callers already handle optional params
- FIX removed dead `fetchRaw*` / `getRaw*` exports from fetch utils
- FIX typo in service/socket file names (`*Sevice` → `*Service`, `ChatsSoket*` → `ChatsSocket*`)
- FIX `IThreadMember` no longer redeclares `id` (already inherited from `ThreadMemberModel`)

## [0.0.13] - 2026-04-22

### New features

- ADDED `ThreadMember` class — `thread.members` is now `IThreadMember[]`, populated from raw thread data on instantiation
- ADDED `ThreadMember.removeFromThread()` — removes the member from its thread; no args needed (thread context baked in at instantiation)
- ADDED `IThreadMember.contact` is now an `IContact` instance — full contact methods (e.g. `sendMessage`) available directly on the member
- ADDED `IThreadMember` type re-exported from the package root

### Internals

- `ThreadModel` narrowed: `id` made required (`NonNullable<WebitelImApiGatewayV1Thread['id']>`)
- `ThreadMemberModel` narrowed: `id` made required, `contact` typed as `IContact`

## [0.0.12] - 2026-04-22

### New features

- ADDED `useThreadsService().fetchThread(threadId)` — fetch single thread by ID; throws if not found (uses `GET /v1/threads?ids[]=` until a dedicated endpoint exists)
- ADDED `Thread.addMember(params)` / `useThreadsService().addMember(threadId, params)` — add a member to a thread
- ADDED `Thread.removeMember(params)` / `useThreadsService().removeMember(threadId, params)` — remove a member from a thread
- ADDED `ThreadMemberRole` enum, `ThreadMemberModel`, `ThreadMemberContact`, `ThreadAddMemberParams`, `ThreadRemoveMemberParams` types — re-exported from the package root

### Fixes

- FIXED `SocketThreadModel`: field renamed `kind` → `type` to match server contract

### Internals

- member management isolated into `threads/modules/members` (own API, types, utils)
- CI: GitHub Actions workflows added for lint (`biome ci`), typecheck (`vue-tsc --noEmit`), and tests (`vitest run`)
- biome config updated; all source files reformatted

## [0.0.11] - 2026-04-21

### Breaking changes

- `Message` model: `{ document: { body, document } }` → `{ body, documents: [] }`, same for `images`

### Internals

- up `@webitel/api-services`
- internals refactors according to Message model changes

## [0.0.10] - 2026-04-17

### Breaking changes

- REMOVED `{ body, documents, images }` shape from `Thread.sendMessage`...
- ... ADDED `{ body, attachments }` shape, where `attachments` is a tagged union `{ type: MessageAttachmentType, files }` — a single message carries at most one attachment kind alongside text
- MOVED `sendId` out of the payload into a second optional options arg: `sendMessage(params, { sendId? })`

### New features

- ADDED `Contact.sendMessage({ body, attachments }, { sendId? })` — mirrors `Thread.sendMessage` but targets a contact peer (uploads file via `${sub}:${iss}` storage key, no thread required)
- ADDED public `MessageAttachmentType` const-enum (`Documents` / `Images`) for typing/switching on attachment kinds

### Internals

- shared `IMessageSender` interface extracted to `modules/messages`; both `IThread` and `IContact` now implement it, guaranteeing a single `sendMessage` contract across peer types
- internal `resolveUploadKey` utility extracted — picks `threadId` or `${sub}:${iss}` for the storage upload endpoint

## [0.0.9] - 2026-04-17

### Breaking changes

- REMOVED `Thread.sendTextMessage` / `.sendDocumentMessage` / `.sendImageMessage`...
- ... ADDED unified method `Thread.sendMessage({ body, documents, images })` as a replacement

### Updates

- re-gen and updated `@webitel/api-services`
