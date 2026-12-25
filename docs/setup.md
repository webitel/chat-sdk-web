English | [Українська](uk/setup.md)

# Setup and conventions

What every other guide assumes: the two configs, how entities and services
relate, what the data looks like, and how failures surface.

**For which approach:** [all three](approaches.md). Not chosen one yet?
[Start here](overview.md#choose-an-approach).

- [Configs](#configs)
- [Entities and services](#entities-and-services)
- [Data shapes](#data-shapes)
- [Paging](#paging)
- [Errors](#errors)
- [Account and contacts](#account-and-contacts)
- [Data from the chat](#data-from-the-chat)

## Configs

The SDK talks to the IM gateway over two transports, each with its own config.

```ts
import { createServiceConfig, createSocketConfig } from '@webitel/chat-web-sdk';

// REST: every service and entity method
const serviceConfig = createServiceConfig({
	baseUrl: 'https://your-host/api',
	accessToken: () => auth.token,
	// optional: upload files to the IM gateway's media endpoint, which also
	// takes a guest's token (else to {baseUrl}/storage, Webitel users only).
	// A full URL, or a path from the host root ('/im/media'): it is not under /api
	mediaUrl: 'https://your-host/im/media',
});

// WebSocket: passed to createChatsSocketClient, together with serviceConfig
const socketConfig = createSocketConfig({
	baseUrl: 'wss://your-host/chat/ws',
	accessToken: () => auth.token,
});
```

`accessToken` is a string, a getter or an async getter.

Prefer a getter: it is read on every request and on every socket (re)connect, so
a refreshed token is picked up without recreating anything.

A string is fixed for the config's life.

REST requests carry the token as the `X-Webitel-Access` header; the socket sends
it in its first frame after opening.

`serviceConfig` owns an axios instance, `serviceConfig.axiosInstance`; add
interceptors to it for cross-cutting concerns such as logging or handling `401`:

```ts
serviceConfig.axiosInstance.interceptors.response.use(undefined, (error) => {
	if (error.response?.status === 401) auth.logout();
	return Promise.reject(error);
});
```

Create each config once and share it: entities keep the config they were created
with, so their methods call the same instance.

## Entities and services

Each REST area has a **service**, created from the config, whose methods take
ids:

```ts
import { createMessagesService, createThreadsService } from '@webitel/chat-web-sdk';

const threadsService = createThreadsService(serviceConfig);
const messagesService = createMessagesService(serviceConfig);
```

What a service returns is wrapped in **entities**: plain response data plus
methods that act on that object, so you do not pass its id around.

| Entity | From | Acts on |
| --- | --- | --- |
| `IThread` | `fetchThreads`, `fetchThread`, `createThread`, `fetchUpdates` (`threads[].dialog`) | the thread: send, history, members, tags, read… |
| `ISocketThread` | the socket's `ThreadCreated` | the same actions; its fields as the socket sends them (`members` as peers, `createdAt` in Unix ms) |
| `IThreadMember` | `thread.members`, `upgradePreviewToFullMember` | one member: remove, permissions |
| `IMessage` | `thread.fetchMessageHistory()`, `searchMessages`, `fetchUpdates` | one message: edit, delete, react, read, forward… |
| `ISocketMessage` | the socket's `ThreadMessage` | the same actions as `IMessage` |
| `IContact` | `createContactsService(…).fetchContacts()` | sending to a contact without a thread |
| `ILeftThread` | `searchLeft`, `findLeftThread` | a thread the caller left: read only |

Entity methods send the request and return the response. They **do not change
the entity** they were called on: after `message.edit('fixed')`, that
`message.body` is still the old text.

Keep your own state up to date from the responses and the socket's events, or
let the [thread timeline](timeline.md) do it.

`IThread` and `IContact` are both message **peers**: they share `sendMessage`,
`sendContact`, `sendLocation` and `sendInteractive` (`IMessageSender`), so code
that sends can take either. See [messages](messages.md#sending).

## Data shapes

- **Keys are camelCase.** The gateway speaks snake_case; the SDK converts keys
  both ways, and only keys: values are kept as sent, by every endpoint and the
  socket.

  Tag names, ids and other string array items stay as they are (`vip_customer`
  stays `vip_customer`); `metadata` and `variables` are user data, so their keys
  are kept too.

  The one exception is `fields`, which names response fields: write it in
  camelCase, the SDK converts it.

- **REST int64 fields are strings**: `seq`, `createdAt`, `updatedAt`,
  `durationMs` and other timestamps. Counts such as `unreadCount` are numbers.

  Convert with `Number(...)` when you need arithmetic; Unix-ms timestamps fit
  safely in a JS number.

- **Socket payloads use numbers** for the same fields, and string message
  `type`s (`text`, `image`, …) where REST history has numeric codes. This is how
  each server sends them (ADR 2).

  `toChatMessage` turns either into one `ChatMessage` shape with numbers; the
  [timeline](timeline.md) uses it.

- Response types are the gateway's own (`@webitel/api-services` models), so most
  fields are optional: the gateway omits empty values.

## Paging

Lists use one of two styles:

| Style | Used by | Request | Response |
| --- | --- | --- | --- |
| **Page** | `fetchThreads`, `fetchContacts`, `searchLeft`, `searchTags` | `{ page, size }`, `page` from 1 | `next: true` while there is another page |
| **Cursor** | `fetchMessageHistory`, `searchMessages` | `{ cursorId?, cursorBefore?, cursorAround?, size? }`; the first page has no cursor | `nextCursor.id` / `prevCursor.id` |

A cursor is a message id to page from, so new messages arriving between calls do
not shift the page. See [messages](messages.md#history).

## Errors

- **REST calls** reject with the axios error (`AxiosError`): the gateway's
  status is in `error.response.status` and its message in `error.response.data`.

  A few methods also reject with a plain `Error`:

  - before sending, when a required argument is missing (for example a file
    upload without files, or `message.markRead()` on a message without
    `threadId`);

  - after sending, when the response lacks the entity it should create
    (`createThread`, `upgradePreviewToFullMember`).

- **Best-effort batch calls** succeed even when some items did not:
  `deleteMessages` and `forwardMessages` return `skipped` with a reason per
  item. Check it.

- **Socket** failures have their own errors and an `Error` event: see
  [socket](socket.md#errors).

## Account and contacts

```ts
import { createAccountService, createContactsService } from '@webitel/chat-web-sdk';

// who is signed in (GET /v1/auth/token)
const account = await createAccountService(serviceConfig).getAccount();

// IM contacts the caller can write to; `q` searches, `page` / `size` page
const { items, next } = await createContactsService(serviceConfig).fetchContacts({
	q: 'ann',
	size: 20,
});
await items[0].sendMessage({ body: 'Hello' });
```

A contact's send methods address the message to the contact (`sub` / `iss`)
rather than to a thread id.

### A guest's token

An app for end users (a chat widget on a site) gets its own token from the
gateway: `issueToken` posts `POST /v1/auth/token` with the app's `clientId` and
the end user's `identity`.

Where the identity comes from (a portal login, a captcha) is the app's concern.

```ts
const accountService = createAccountService(serviceConfig);
let auth = await accountService.issueToken(
	{
		clientId: 'your-app-client-id',
		identity: { sub: visitorId, iss: 'https://your-site', name: 'Ann' },
	},
	{ headers: { 'X-Webitel-Device': deviceId } }, // optional
);
// auth.token: { accessToken, expiresIn, refreshToken? }; auth.contact: the guest

// later, before it expires
auth = await accountService.issueToken({ refreshToken: auth.token?.refreshToken });
```

`issueToken` goes out without the config's token: its getter is not called (it
may be waiting for this very token) and no `X-Webitel-Access` is sent.

So the same `serviceConfig` can read the token `issueToken` returned:
`accessToken: () => auth?.token?.accessToken`.

`identity.metadata` is sent as given.

## Data from the chat

Most of what the SDK returns was written by someone else in the chat: message
bodies, contact and member names, file names, button labels, variables, and the
URLs of attachments. Treat it as input to your app.

- **Show it as text.** Render these values with text bindings (`{{ }}` in Vue,
  `{value}` in JSX) or `textContent`.

  Do not pass them to `v-html`, `innerHTML`, or a markdown renderer that keeps
  raw HTML.

- **Check URLs before linking them.** A document's `url` or an image's `link` is
  the sender's value.

  Before putting it into `href` or `src`, allow the schemes you expect and drop
  the rest:

  ```ts
  const safeUrl = (value?: string): string | undefined => {
  	if (!value) return undefined;
  	try {
  		const url = new URL(value, window.location.href);
  		return ['https:', 'http:', 'blob:'].includes(url.protocol)
  			? url.href
  			: undefined;
  	} catch {
  		return undefined;
  	}
  };
  ```
- **Take ids from the SDK, not from the address bar alone.** When a thread or
  message id comes from a route, a deep link or a form, match it against data the
  SDK returned (the thread list, the thread you fetched) before calling methods
  with it.

- **Keep the token out of logs.** Entities (`IThread`, `IMessage`, `IContact`,
  `IThreadMember`) keep their config out of `JSON.stringify` and `Object.keys`,
  and a failed REST call's `error.config.headers` no longer holds
  `X-Webitel-Access`.

  The configs themselves do hold the token: do not log or serialize
  `serviceConfig` or `socketConfig`.

- **Use `https://` and `wss://`.** The token goes with every request and on every
  socket connect.

  The configs print a console warning when `baseUrl` is `http://` or `ws://` on a
  host other than `localhost` / `127.0.0.1`.

- **Prefer a token getter** (see [Configs](#configs)), so a short-lived token is
  refreshed instead of kept for the config's life.
