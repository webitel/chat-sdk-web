English | [Українська](uk/overview.md)

# Overview: where to start

The SDK has many tools, and you need only some of them. Which ones depends on the
**approach** you build with, so start there:

1. [Choose an approach](#choose-an-approach).
2. Read its section in [three approaches](approaches.md): an explanation and
   examples.
3. Use [where to go for what](#where-to-go-for-what) to find the rest.

- [The three approaches](#the-three-approaches)
- [Choose an approach](#choose-an-approach)
- [Where to go for what](#where-to-go-for-what)
- [What belongs to which approach](#what-belongs-to-which-approach)
- [What the SDK leaves to you](#what-the-sdk-leaves-to-you)

## The three approaches

| Approach | In short | You write |
| --- | --- | --- |
| [1. The timeline](approaches.md#approach-1-the-timeline) | the SDK keeps the messages up to date, you render them | the UI |
| [2. Classes](approaches.md#approach-2-classes) | you get objects with methods and keep the state yourself | the UI, loading, live updates, catching up |
| [3. Service endpoints](approaches.md#approach-3-service-endpoints) | one call, one request, by id; nothing is kept | whatever happens around the call |

## Choose an approach

Answer in order and stop at the first match:

1. **Is there a conversation on screen that must update live?**
   No → [approach 3](approaches.md#approach-3-service-endpoints).

2. **Must its messages live in your own store or model?**
   Yes → [approach 2](approaches.md#approach-2-classes).

3. **Otherwise** → [approach 1](approaches.md#approach-1-the-timeline).

By what you are building:

| You are building | Approach | Start with |
| --- | --- | --- |
| an operator workspace, a customer chat, a site widget | 1 | [an open conversation](approaches.md#example-an-open-conversation) |
| a thread list with unread counts and "typing…" | 1 | [the thread list](approaches.md#example-the-thread-list-next-to-it) |
| a chat inside an app whose data is in Pinia / Redux / Zustand | 2 | [a conversation in your store](approaches.md#example-an-open-conversation-in-your-store) |
| a chat with its own message model | 2 | [a conversation in your store](approaches.md#example-an-open-conversation-in-your-store) |
| an unread badge or a counter, no conversation | 3 | [an unread badge](approaches.md#example-an-unread-badge) |
| a script, a bot, a Node integration, an admin tool | 3 | [actions by id](approaches.md#example-one-off-actions-by-id) |
| a search, an audit, a read-only history of a closed chat | 3 | [search](messages.md#search-and-edit-history), [history](messages.md#history), [left threads](threads.md#threads-the-caller-left) |

You can [mix approaches](approaches.md#mixing-approaches), as long as each thread
on screen has one owner of its state.

## Where to go for what

Find your need, then take the link in your approach's column.

| I need to… | 1. Timeline | 2. Classes | 3. Service endpoints |
| --- | --- | --- | --- |
| set the host and the token | [configs](setup.md#configs) | [configs](setup.md#configs) | [configs](setup.md#configs) |
| get a token for a site guest | [guest's token](setup.md#a-guests-token) | [guest's token](setup.md#a-guests-token) | [guest's token](setup.md#a-guests-token) |
| use a customer's token from your own identity provider | `clientId` in [configs](setup.md#configs) | `clientId` in [configs](setup.md#configs) | `clientId` in [configs](setup.md#configs) |
| connect live events | [socket](socket.md#quick-start) | [socket](socket.md#quick-start), [events](socket.md#events) | only to react to [events](socket.md#events) |
| show connection status | [connection object](socket.md#the-connection-in-one-object) | [connection object](socket.md#the-connection-in-one-object) | — |
| show a conversation | [timeline](timeline.md#createthreadtimeline) | [history](messages.md#history), [update functions](timeline.md#your-own-store-the-update-functions) | [history](messages.md#history) |
| send text or files | [actions](timeline.md#actions); parameters in [sending](messages.md#sending) | [sending](messages.md#sending) | [sending](messages.md#sending) |
| edit, delete, react | [actions](timeline.md#actions) | [message methods](messages.md#edit-delete-react-read) | [service methods](messages.md#edit-delete-react-read) |
| retry a failed message | [retry](timeline.md#can-it-be-retried) | [replies and retries](messages.md#replies-retries-files-already-uploaded) | [replies and retries](messages.md#replies-retries-files-already-uploaded) |
| show ✓ / ✓✓ | [delivery status](timeline.md#delivery-and-read-status) | [delivery status](timeline.md#delivery-and-read-status) | — |
| tell whose message it is | [author](timeline.md#who-wrote-a-message) | [author](timeline.md#who-wrote-a-message) | — |
| show "Ann joined" | [system messages](timeline.md#system-messages) | [system messages](timeline.md#system-messages) | — |
| show the chat from before a guest logged in | [merged threads](timeline.md#merged-threads) | [merged threads](timeline.md#merged-threads) | [history](messages.md#history) |
| show "typing…" | [typing](timeline.md#typing) | [typing](messages.md#typing-and-reading-a-thread) | — |
| show a thread list | [previews](timeline.md#thread-previews) | [listing](threads.md#listing-and-fetching) | [listing](threads.md#listing-and-fetching) |
| catch up after a drop | nothing to do | [updates](updates.md) | request the data again |
| add or remove members, transfer | [members](threads.md#members-and-transfer) | [members](threads.md#members-and-transfer) | [members](threads.md#members-and-transfer) |
| snooze or tag a thread | [tags](threads.md#tags) | [tags](threads.md#tags) | [tags](threads.md#tags) |
| get unread counters | `counters` in [previews](timeline.md#thread-previews) | [counters](threads.md#creating-threads-counters-crm-contact-bot-handover) | [counters](threads.md#creating-threads-counters-crm-contact-bot-handover) |
| use it in React / Vue | [in a framework](timeline.md#in-a-framework) | your store's own way | — |
| handle errors | [errors](setup.md#errors), [failure codes](timeline.md#snapshot) | [errors](setup.md#errors), [socket errors](socket.md#errors) | [errors](setup.md#errors) |

## What belongs to which approach

If a tool is not for your approach, you can skip it and its section.

| Tool | 1. Timeline | 2. Classes | 3. Service endpoints |
| --- | --- | --- | --- |
| `createServiceConfig` | yes | yes | yes |
| `createChatsSocketClient` | yes | yes | only to react to events |
| services: `createThreadsService`, `createMessagesService`, … | to get threads | to get the objects | **the main tool** |
| methods of `IThread` | members, tags, variables | **the main tool** | not needed |
| methods of `IMessage` / `ISocketMessage` | not needed: act on the timeline | **the main tool** | not needed |
| `createThreadTimeline` | **the main tool** | no: a second copy of your state | no |
| `createThreadPreviews`, `createTypingTracker`, `createThreadTyping` | yes | if the list and typing may live outside your store | no |
| update functions: `applySocketEvent`, `applyHistoryPage`, `applyActionResult`, `applyUpdates`, `applyReadStates`, `createTimelineState` | no: the timeline calls them | yes | no |
| `toChatMessage`, `toReadStates` | no: the timeline calls them | yes | to render a read-only history |
| `getMessageDelivery`, `getMessageAuthor`, `toMemberChange`, `toMessageOwner` | yes | yes | no |
| `canRetryMessage` | yes | no: it is about `timeline.retry` | no |
| `isContactCentreMember`, `isInternalThread` | in an operator workspace | in an operator workspace | no |
| `createUpdatesService().fetchUpdates` | no: the timeline calls it | yes | no |

## What the SDK leaves to you

In every approach:

- **Authentication.** You pass a token or a getter; refreshing it is your app's
  job.

- **The thread list.** Fetching, each row's data and the order
  (`createThreadPreviews`) are here; which threads a tab shows, and paging, are
  yours.

- **Rendering.** `ChatMessage` is data. Markup, grouping by day, "edited" labels
  and avatars are your UI's.

- **Persistence.** Nothing is cached between page loads; keep the
  `updatesCursor` yourself if you want to catch up across reloads.
