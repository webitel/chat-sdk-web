# Chat Web SDK - Vue example

A Vue 3 chat client built on this SDK:

- **Connect form**: gateway URLs and token, `createSocketConfig` /
  `createServiceConfig`, `createChatsSocketClient` with reconnect and
  `followBrowserNetwork` (`src/composables/use-socket.ts`). The header shows
  `getConnection()`: "Signing in…", "Reconnecting in 4 s"; a drop keeps the
  chat on screen.
- **Threads, contacts and account** panels from their services. The thread
  list's last message, unread count, order and unread total come from
  `createThreadPreviews`, and "…is typing" from one `createTypingTracker`
  (`src/modules/threads/threads-panel.vue`).
- **Open thread** on `createThreadTimeline` and `createThreadTyping`: history
  with "load older", optimistic send, retry of a failed message (one the
  server never got can also be discarded), replies, location and contact
  cards, edit, delete, react, interactive buttons (the pressed one
  highlighted), ✓ / ✓✓ from `getMessageDelivery`, "Ann joined / left" rows
  from `toMemberChange`, mark read, typing indicator
  (`src/composables/use-active-chat.ts`).
- **Members and variables** of the open thread, through the entity methods.
- The caller's own `MemberAdded` / `MemberLeft` events.

## Prerequisites

- A Webitel IM gateway: its HTTP API and WebSocket URLs, and an access token.
- The SDK built from this repository. The example uses features that may not
  be published yet, so link the local build rather than installing `latest`:

```bash
# in the repository root
npm install
npm run build
```

```bash
# in examples/vue
npm install
npm link ../..
```

## Configure

Copy `.env.example` to `.env` and set `VITE_HTTP_BASE_URL`,
`VITE_WS_BASE_URL` and, optionally, `VITE_WS_ACCESS_TOKEN`. They only fill the
connect form; you can type the values there instead.

## Run

```bash
npm run dev
```

Open the URL Vite prints. After changing the SDK, run `npm run build` in the
repository root again (or `npm run build:watch` there while you work).
