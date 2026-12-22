English | [Українська](uk/messages.md)

# Messages

Methods here send the request and return the response; they do not change
the message they were called on. For messages kept up to date, see the
[thread timeline](timeline.md).

Messages come from history (`thread.fetchMessageHistory()`, `IMessage`) and
from the socket (`ChatsSocketMessage.ThreadMessage`, `ISocketMessage`). Both
carry the actions below; the service methods take ids instead.

```ts
import { createMessagesService } from '@webitel/chat-web-sdk';

const messagesService = createMessagesService(serviceConfig);
```

- [Sending](#sending)
- [History](#history)
- [Edit, delete, react, read](#edit-delete-react-read)
- [Typing and reading a thread](#typing-and-reading-a-thread)
- [Interactive buttons](#interactive-buttons)
- [Contact cards, locations, interactive messages, notes, forwarding](#contact-cards-locations-interactive-messages-notes-forwarding)
- [Search and edit history](#search-and-edit-history)
- [Replies, retries, files already uploaded](#replies-retries-files-already-uploaded)

## Sending

`sendMessage(params, { sendId?, onProgress?, onUploaded?, signal? })` is on every peer
(`IThread`, `IContact`).
A message has an optional text `body` and at most one kind of
`attachments`:

```ts
import { MessageAttachmentType } from '@webitel/chat-web-sdk';

await thread.sendMessage({
	body: 'Hello',
});

await thread.sendMessage({
	body: 'The contract', // caption, optional
	attachments: {
		type: MessageAttachmentType.Documents, // or MessageAttachmentType.Images
		files: [
			...(input.files ?? []),
		], // a File or File[]
	},
});
```

- Files are uploaded first, then sent as one message. Images go out as a
  document message too: the gateway has no image endpoint
  ([ADR 5](adr/0005-images-sent-as-documents.md)).
  An empty `files` rejects before anything is sent.
- **Where files go**: with `mediaUrl` on the service config
  ([setup](setup.md#configs)), to the IM gateway's media endpoint, one file
  after another (`POST {mediaUrl}` opens an upload, `PUT {mediaUrl}?uploadId=…`
  sends the bytes). It takes a guest's token, so an app for end users needs
  it. When one file fails, the ones before it stay uploaded but unused, and
  sending again uploads them again. Without `mediaUrl`, to
  `{baseUrl}/storage/file/{key}/upload`, `{key}` being the thread id, or
  `sub:iss` for a contact with no thread yet; it takes a Webitel user's
  token only.
- **`onProgress`** gets `{ loaded, total }` in bytes, all files of the send
  together. **`signal`** (an `AbortSignal`) aborts the upload, and the send
  if it has not gone out yet; the promise rejects. A send already going out
  is not cancelled: the server may have it, so its outcome would be unknown.
  **`onUploaded`** gets the files' storage ids (`{ id, fileName, mimeType,
  sizeBytes }[]`, in the order given) once they are uploaded, before the
  message goes out: what sends them again by reference (below). Not called
  for files sent by reference.
  Sends without files ignore all three. The [timeline](timeline.md) takes them as
  `timeline.send(params, { onProgress, signal })`; an aborted send is
  removed from it. It tells an abort by the error, the signal's `reason` or
  axios' `CanceledError`, so an axios interceptor of yours should pass a
  cancel on as one of them. An upload to `mediaUrl` aborted while its bytes go is
  closed on the server with `DELETE {mediaUrl}?uploadId=…`.

```ts
const controller = new AbortController();
await thread.sendMessage(
	{
		attachments: {
			type: MessageAttachmentType.Documents,
			files,
		},
	},
	{
		onProgress: ({ loaded, total }) => (percent.value = (loaded / total) * 100),
		signal: controller.signal, // controller.abort() on "cancel"
	},
);
```

- **`sendId`** is your own id for the send. The server's `ThreadMessage`
  echo carries it back, so you can replace an optimistic "sending…" bubble
  with the real message. The [timeline](timeline.md) does this for you.
- The response carries the new message's `id`. The message itself arrives on
  the socket as `ThreadMessage`, for the sender too.
- Other kinds (contact cards, locations, interactive, internal notes) have
  their own methods: see [below](#contact-cards-locations-interactive-messages-notes-forwarding).
- Without an entity, `messagesService.sendTextMessage({ to, body })`,
  `sendDocumentMessage({ to, … })` and `sendImageMessage(…)` take the
  recipient as `to`: `{ threadId }` or `{ contact: { sub, iss } }`. Their
  params are `MessageSendTextParams`, `MessageSendDocumentParams` and
  `MessageSendImageParams`.

## History

`thread.fetchMessageHistory(params?)` (or
`messagesService.fetchMessageHistory(threadId, params?)`) returns a page of
`IMessage`, with cursors to page on.

```ts
// the newest page
const page = await thread.fetchMessageHistory({
	size: 50,
});

// the page before it: older than the oldest message shown
const older = await thread.fetchMessageHistory({
	size: 50,
	cursorId: oldestShown.id,
	cursorBefore: false,
});
```

| Param                       |                                                                                              |
| --------------------------- | -------------------------------------------------------------------------------------------- |
| `size`                      | messages per page                                                                            |
| `cursorId`                  | the message to page from; omit for the newest page                                           |
| `cursorBefore`              | `false`: messages older than the cursor; `true`: newer                                       |
| `cursorAround`              | `size` messages centred on the cursor, ignoring `cursorBefore`: open a search hit in context |
| `ids`, `senderIds`, `types` | filters                                                                                      |

The response has `items` (order them by `seq` to show them); `nextCursor` /
`prevCursor`, to continue from the page's oldest / newest message; and
`updatesCursor`, the cursor to
[catch up](updates.md) from. `nextCursor` / `prevCursor` are `{ id }`: pass
`.id` as the next `cursorId`.

A thread the caller has left (`ILeftThread`) has `fetchMessageHistory` too
(`messagesService.fetchLeftThreadMessageHistory`,
`GET /v1/threads/{id}/left_threads/messages`): the messages of the periods
the caller was a member, with the same params except `cursorAround`.

To show a history without a [timeline](timeline.md) (a closed chat), turn
each item into a `ChatMessage` with `toChatMessage`, and the thread's read
positions into a timeline's `readStates` with `toReadStates(thread)`:

```ts
import {
	getMessageDelivery,
	toChatMessage,
	toReadStates,
} from '@webitel/chat-web-sdk';

const messages = page.items.map((item) =>
	toChatMessage(item, {
		threadId: thread.id,
	}),
);
const readStates = toReadStates(thread);
getMessageDelivery(
	{
		readStates,
		selfMemberId,
	},
	messages[0],
);
```

## Edit, delete, react, read

| Message method                      | Service method                          | Endpoint                           | Others receive           |
| ----------------------------------- | --------------------------------------- | ---------------------------------- | ------------------------ |
| `message.edit(body)`                | `editMessage(id, { body })`             | `PATCH /v1/messages/{id}`          | `MessageEdited`          |
| `message.delete()`                  | `deleteMessages(ids)`                   | `POST /v1/messages/delete`         | `MessageDeleted`         |
| `message.react(emoji, { sendId? })` | `setReaction(id, { emoji, sendId? })`   | `POST /v1/messages/{id}/reaction`  | `MessageReaction`        |
| `message.markRead()`                | `markRead(threadId, { id?, upToSeq? })` | `POST /v1/threads/{threadId}/read` | `MessageStatus` (`read`) |

- **Edit** replaces the `body`, which must not be empty. Only the sender or an
  authorized user may edit. The response carries the new `version` and
  `editedAt`.
- **Delete** works on the caller's own messages in an active chat. It is
  best-effort: `deleteMessages` returns `deletedIds` and `skipped` (each with a
  `reason`), and does not fail the whole call for one message.
- **React** sets the caller's one reaction per message. `''` clears it; a
  different emoji replaces it; the same emoji again changes nothing. The
  response's `action` says which happened (`SET`, `REMOVED`, `UNCHANGED`).
  `sendId` comes back on the `MessageReaction` event so an optimistic UI can
  match it.
- **Read** marks the thread read up to the message, inclusive. `upToSeq` wins
  over `id` when both are set. The read position only moves forward, so
  reading an older message changes nothing. `message.markRead()` uses the
  message's `threadId` and rejects when it has none (a hand-made message,
  say).

```ts
socket.onMessage(ChatsSocketMessage.ThreadMessage, (data) => {
	const message = data as ISocketMessage;
	void message.markRead();
});

const { skipped } = await messagesService.deleteMessages([
	'm-1',
	'm-2',
]);
```

Request and response keys are converted between camelCase and snake_case;
values are not: ids and emoji arrive and leave as they are.

## Typing and reading a thread

| Thread method                                     | Service method                  | Endpoint                       | Others receive           |
| ------------------------------------------------- | ------------------------------- | ------------------------------ | ------------------------ |
| `thread.sendTyping({ previewText?, timeoutMs? })` | `sendTyping(threadId, params?)` | `POST /v1/threads/{id}/typing` | `Typing`                 |
| `thread.markRead({ id } \| { upToSeq })`          | `markRead(threadId, params)`    | `POST /v1/threads/{id}/read`   | `MessageStatus` (`read`) |

- **Typing** is real-time only: never stored, never pushed. The indicator
  stays for `timeoutMs` (server default about 6s, at most 30s), so call it
  again while the user keeps typing, not on every keystroke. `previewText` is a
  live draft (at most 1024 bytes) shown only where the preview feature is on;
  `''` clears a shown preview.
- **Read** up to `upToSeq` when you know the last seq on screen, or up to a
  message `id`. The gateway's older `POST /v1/messages/{id}/read` does the
  same and is not wrapped.

## Interactive buttons

`message.sendInteractiveCallback({ buttonCode, callbackData? })` reports that
the user pressed a button of an interactive message
(`POST /v1/messages/interactive/{id}/callback`). The response echoes the
button, `reactedAt` and `reactedBy`; the other members receive
`InteractiveCallback`.

```ts
await message.sendInteractiveCallback({
	buttonCode: 'confirm',
	callbackData: 'order-42',
});
```

## Contact cards, locations, interactive messages, notes, forwarding

`sendMessage` covers text and files. The other kinds have their own methods
on every peer (`IThread`, `IContact`), with the same `{ sendId? }` options;
the peer is the target.

| Peer method                                                   | Service method                        | Endpoint                        |
| ------------------------------------------------------------- | ------------------------------------- | ------------------------------- |
| `peer.sendContact({ name?, phoneNumber?, email? })`           | `sendContactMessage({ to, … })`       | `POST /v1/messages/contact`     |
| `peer.sendLocation({ latitude, longitude, name?, address? })` | `sendLocationMessage({ to, … })`      | `POST /v1/messages/location`    |
| `peer.sendInteractive({ body?, interactive })`                | `sendInteractiveMessage({ to, … })`   | `POST /v1/messages/interactive` |
| `thread.sendInternalNote({ body, replyToMessageId? })`        | `sendInternalNote({ to, … })`         | `POST /v1/messages/internal`    |
| `message.forward(to, { sendId?, sendAs? })`                   | `forwardMessages({ messageIds, to })` | `POST /v1/messages/forward`     |

- An **internal note** is visible to Webitel users only: it is never delivered
  to the client or to an external messenger.
- **Forwarding** copies the messages into a direct chat with `to`, each
  stamped with its original author; the source chat is untouched. It is
  best-effort: the response lists the new `ids`, the target `threadId`, and
  `skipped` sources.
- `metadata` on a send is your own key/value data and is sent as given: its
  keys are not converted to snake_case.

## Search and edit history

| Method                     | Service method                                                                          | Endpoint                          |
| -------------------------- | --------------------------------------------------------------------------------------- | --------------------------------- |
| —                          | `searchMessages({ q, threadId?, senderIds?, types?, cursorId?, cursorBefore?, size? })` | `GET /v1/messages/search`         |
| `message.fetchRevisions()` | `fetchMessageRevisions(messageId)`                                                      | `GET /v1/messages/{id}/revisions` |

- **Search** matches `q` case-insensitively anywhere in a message body: in one
  thread with `threadId`, otherwise in every thread the caller is in. Hits are
  `IMessage` and carry their `threadId`, so you can open that thread and jump
  to the hit by passing its id as the history cursor. Page with `nextCursor` /
  `prevCursor` from the response. The SDK sends `cursorId` / `cursorBefore` /
  `cursorAround` as the gateway's `cursor.id` / `cursor.before` /
  `cursor.around`; the gateway applies `cursorAround` to history only, so
  open a hit in context there.
- **Revisions** list a message's edits and deletion, oldest first: `version`
  1 is the original, `action` is a `MessageRevisionAction`
  (`MessageRevisionActionCreated` / `…Edited` / `…Deleted`; the values are
  `MESSAGE_REVISION_ACTION_CREATED`, …), and `body` is the text after that change. For a
  deletion, `body` is the text the message still had. Any member of the
  thread can read them; a message that never changed has none.

## Replies, retries, files already uploaded

`sendMessage` takes, besides `body` and `attachments`:

- **`replyToMessageId`**: the message this one answers. The server stores a
  snapshot of it (`replyTo`: its body, type, sender) on the reply.
- **`retryOf`**: a message of the caller's that the server could not deliver
  (`MessageStatus` `failed`, or `failures` in history). The server removes
  it and announces it deleted with `replacedBy` set to the new message.
  Each failure carries `error: { code, message }`; `toChatMessage` and the
  timeline turn it into the message's `failure`
  ([timeline](timeline.md#snapshot)).

`sendContact` and `sendLocation` take both as well.

Files already in storage can be sent by reference instead of uploading them
again, with their storage ids: from a message the server stored (a
`ChatMessage`'s `documents[].id` / `images[].id`), such as the failed message
you retry, or from the send's `onUploaded`:

```ts
await thread.sendMessage({
	attachments: {
		type: MessageAttachmentType.Documents,
		uploaded: [
			{
				id: '42',
				fileName: 'contract.pdf',
				mimeType: 'application/pdf',
			},
		],
	},
	retryOf: failed.id,
});
```

The [thread timeline](timeline.md)'s `retry(id)` does this for you. It keeps
the ids of the files a send uploaded on its message, so a send the server
confirmed but whose copy never came is retried with the same files too.
