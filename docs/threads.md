English | [Українська](uk/threads.md)

# Threads

Thread actions live on the thread (`IThread`, from `fetchThreads` or
`fetchThread`; `ISocketThread` from the socket's `ThreadCreated`) and on the
service, which takes the thread id.

```ts
import { createThreadsService } from '@webitel/chat-web-sdk';

const threadsService = createThreadsService(serviceConfig);
```

- [Listing and fetching](#listing-and-fetching)
- [Members and transfer](#members-and-transfer)
- [Variables](#variables)
- [Threads the caller left](#threads-the-caller-left)
- [Tags](#tags)
- [Creating threads, counters, CRM contact, bot handover](#creating-threads-counters-crm-contact-bot-handover)
- [Previews and member permissions](#previews-and-member-permissions)

Sending and history are on the thread too: see [messages](messages.md).

## Listing and fetching

```ts
const { items, next } = await threadsService.fetchThreads({
	page: 1,
	size: 30,
	unread: true,
});

const thread = await threadsService.fetchThread(threadId);
```

| `fetchThreads` param   |                                                                                      |
| ---------------------- | ------------------------------------------------------------------------------------ |
| `page`, `size`, `sort` | paging; `next` in the response says there is another page                            |
| `q`                    | search text                                                                          |
| `types`                | `DIRECT` / `GROUP` / `CHANNEL`                                                       |
| `ids`, `contactIds`    | only these threads, or threads with these contacts                                   |
| `unread`               | only threads with unread messages                                                    |
| `tags`, `excludeTags`  | the caller's [tags](#tags), e.g. `excludeTags: [ThreadTag.Snoozed]` for the main tab |
| `fields`               | return only these fields                                                             |

Items are `IThread`, with `members` as `IThreadMember`. New threads arrive on
the socket as `ThreadCreated`, an `ISocketThread`: the thread's actions with
the few fields the socket sends (`members` as peers, `createdAt` in Unix ms;
no `lastMsg` or `unreadCount` — fetch the thread for those); `MemberAdded` /
`MemberLeft` with the caller's own `contactId` tell you when the caller
joins or leaves one.

## Members and transfer

| Method                                                      | Service method                   | Endpoint                                     |
| ----------------------------------------------------------- | -------------------------------- | -------------------------------------------- |
| `thread.addMember({ contact, role })`                       | `addMember(threadId, params)`    | `POST /v1/threads/{id}/members`              |
| `thread.removeMember({ id })` / `member.removeFromThread()` | `removeMember(threadId, params)` | `DELETE /v1/threads/{id}/members/{memberId}` |
| `thread.transfer({ contact, role })`                        | `transfer(threadId, params)`     | `POST /v1/threads/{id}/transfer`             |

- `contact` is the IM contact to add (`{ sub, iss }`), `role` a
  `ThreadMemberRole`.
- **Transfer** adds the contact and removes the caller in one operation:
  hand the conversation to a colleague.
- Every member receives `MemberAdded` / `MemberLeft`. The thread also gets a
  `system` message (`member_added`, `member_removed` or `transferred`), so
  the change shows in history and in the [timeline](timeline.md).

## Variables

Thread variables are key/value data attached to a thread, for example by a
flow or bot.

| Method                                                 | Service method                                  | Endpoint                                  |
| ------------------------------------------------------ | ----------------------------------------------- | ----------------------------------------- |
| `thread.locateVariables()`                             | `locateVariables(threadId)`                     | `GET /v1/threads/{id}/variables`          |
| `thread.setVariables({ variables: [{ key, value }] })` | `setVariables(threadId, params)`                | `POST /v1/threads/{id}/variables`         |
| `thread.flushVariables({ keys })`                      | `flushVariables(threadId, params)`              | `DELETE /v1/threads/{id}/variables/flush` |
| —                                                      | `searchVariables({ threadIds?, page?, size? })` | `GET /v1/variables`                       |

- `setVariables` overwrites keys that exist and adds the rest; `flushVariables`
  removes the given keys. Both return the thread's variables after the change.
- Names and values are sent and returned as they are, not case-converted.
- Changes reach the socket as `VariableSet` / `VariableFlush`, which do not
  say which thread: refetch the variables you show.

## Threads the caller left

A thread the caller left is an `ILeftThread`: its data and
`fetchMessageHistory()`, nothing that changes it.

```ts
const { items, next } = await threadsService.searchLeft({
	page: 1,
	size: 30,
});

// one thread by id; null when the caller never left it
const left = await threadsService.findLeftThread(threadId);
```

The backend lists one item per membership period the caller left: `id` is
the thread (from `thread_id`), `membershipId` the period. `findLeftThread`
asks `searchLeft` for the thread alone (`ids`): the gateway has no
single-thread call for left threads. `queue` is the queue the
caller received the thread through, when the backend knows it.
`createLeftThread(raw, { serviceConfig })` wraps raw data you already have.

## Tags

Tags are the caller's own: other members do not see them. Each change reaches
the caller's other sessions as `ThreadTagsChanged` with the full current set.

| Thread method           | Service method                 | Endpoint                             |
| ----------------------- | ------------------------------ | ------------------------------------ |
| `thread.snooze()`       | `snooze(threadId)`             | `POST /v1/threads/{id}/snooze`       |
| `thread.unsnooze()`     | `unsnooze(threadId)`           | `DELETE /v1/threads/{id}/snooze`     |
| `thread.addTag(tag)`    | `addTag(threadId, tag)`        | `POST /v1/threads/{id}/tags`         |
| `thread.removeTag(tag)` | `removeTag(threadId, tag)`     | `DELETE /v1/threads/{id}/tags/{tag}` |
| —                       | `removeTagById(tagId)`         | `DELETE /v1/tags/{id}`               |
| —                       | `searchTags({ page?, size? })` | `GET /v1/tags`                       |

- **Snooze** is the `snoozed` tag (`ThreadTag.Snoozed`): the thread moves to
  the caller's Snoozed tab and comes back on its own when anyone but the
  caller writes to it, or when the caller leaves it. Both calls succeed when
  there is nothing to change.
- `addTag` returns the stored tag (`{ id, tag, threadId, createdAt }`);
  `removeTagById` takes that `id`. `removeTag` goes by name, is URL-encoded,
  and succeeds when the tag is absent.
- `searchTags` lists the tag names the caller uses (`{ tags, next }`), e.g. for
  autocomplete. Filter threads on tags with `fetchThreads({ tags, excludeTags })`.
- Tag names are sent and returned as they are, by the tag endpoints, the
  `fetchThreads` filter and a thread's `tags`: `vipCustomer` stays
  `vipCustomer`, `vip_customer` stays `vip_customer`.

## Creating threads, counters, CRM contact, bot handover

| Thread method                        | Service method                                     | Endpoint                             |
| ------------------------------------ | -------------------------------------------------- | ------------------------------------ |
| —                                    | `createThread({ direct: { member } })` → `IThread` | `POST /v1/threads`                   |
| —                                    | `fetchCounters({ types? })`                        | `GET /v1/threads/counters`           |
| —                                    | `fetchUnreadSummary()`                             | `GET /v1/threads/unread`             |
| `thread.setCrmContact(crmContactId)` | `setCrmContact(threadId, crmContactId)`            | `PUT /v1/threads/{id}/crm_contact`   |
| `thread.takeOverFromBot()`           | `takeOverFromBot(threadId)`                        | `POST /v1/threads/{id}/bot/takeover` |
| `thread.handBackToBot()`             | `handBackToBot(threadId)`                          | `POST /v1/threads/{id}/bot/handback` |

- **`createThread`** opens a direct thread with `direct.member` (`{ sub, iss }`
  of an IM contact) as the second member. The members receive
  `ThreadCreated`.
- **`fetchCounters`** returns `{ all, active, snoozed }`, each
  `{ total, unreadChats }`: the chat panel's tabs. `types` limits it to
  `DIRECT` / `GROUP` / `CHANNEL` threads.
- **`fetchUnreadSummary`** returns `{ unreadChats, unreadMessages }` for the
  caller; `unreadMessages` is an int64 string.
- **`setCrmContact`** stores the CRM contact the operator picked for the
  thread; `''` clears it. Linking the IM contact to the CRM contact itself is
  done in the CRM API.
- **Bot handover**: `takeOverFromBot` hands the conversation from the
  thread's bot to the operator; `handBackToBot` returns it, and the operator
  stays in the thread.

## Previews and member permissions

A **preview** gives a contact read access to a thread for a while without
making it a member.

| Method                                                                    | Service method                                        | Endpoint                                                |
| ------------------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------- |
| `thread.givePreview({ contact, durationMs? })`                            | `givePreview(threadId, params)`                       | `POST /v1/threads/{id}/preview`                         |
| `thread.removeFromPreview({ contact })`                                   | `removeFromPreview(threadId, params)`                 | `POST /v1/threads/{id}/preview/remove`                  |
| `thread.upgradePreviewToFullMember({ contact, role? })` → `IThreadMember` | `upgradePreviewToFullMember(threadId, params)`        | `POST /v1/threads/{id}/preview/upgrade`                 |
| `member.fetchPermissions()`                                               | `fetchMemberPermissions(threadId, memberId)`          | `GET /v1/threads/{id}/members/{memberId}/permissions`   |
| `member.updatePermissions({ canSendMessages?, … })`                       | `updateMemberPermissions(threadId, memberId, update)` | `PATCH /v1/threads/{id}/members/{memberId}/permissions` |

- `durationMs` counts from now and is an int64 string. Giving a preview that
  is still active extends it. The response's `preview` has `expiresAt`.
- **Upgrade** revokes the preview and adds the contact as a member in one step
  (`role` defaults on the server), returning the new member.
- **Permissions** are flags: `canSendMessages`, `canAddMembers`,
  `canRemoveMembers`, `canChangeMembersPermissions`, `canChangeThreadInfo`,
  `canDeleteMessages`. `updatePermissions` changes only the flags you pass
  and returns the member's permissions after the change. The gateway takes
  them as query parameters; the SDK sends them that way.
