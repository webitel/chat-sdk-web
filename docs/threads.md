# Threads

Thread actions live on the thread (`IThread`, from `fetchThreads`,
`fetchThread` or the socket's `ThreadCreated`) and on the service, which takes
the thread id.

```ts
import { createThreadsService } from '@webitel/chat-web-sdk';

const threadsService = createThreadsService(serviceConfig);
```

## Tags

Tags are the caller's own: other members do not see them. Each change reaches
the caller's other sessions as `ThreadTagsChanged` with the full current set.

| Thread method | Service method | Endpoint |
| --- | --- | --- |
| `thread.snooze()` | `snooze(threadId)` | `POST /v1/threads/{id}/snooze` |
| `thread.unsnooze()` | `unsnooze(threadId)` | `DELETE /v1/threads/{id}/snooze` |
| `thread.addTag(tag)` | `addTag(threadId, tag)` | `POST /v1/threads/{id}/tags` |
| `thread.removeTag(tag)` | `removeTag(threadId, tag)` | `DELETE /v1/threads/{id}/tags/{tag}` |
| — | `removeTagById(tagId)` | `DELETE /v1/tags/{id}` |
| — | `searchTags({ page?, size? })` | `GET /v1/tags` |

- **Snooze** is the `snoozed` tag (`ThreadTag.Snoozed`): the thread moves to
  the caller's Snoozed tab and comes back on its own when anyone but the
  caller writes to it. Both calls succeed when there is nothing to change.
- `addTag` returns the stored tag (`{ id, tag, threadId, createdAt }`);
  `removeTagById` takes that `id`. `removeTag` goes by name, is URL-encoded,
  and succeeds when the tag is absent.
- `searchTags` lists the tag names the caller uses (`{ tags, next }`), e.g. for
  autocomplete. Filter threads on tags with `fetchThreads({ tags, excludeTags })`.
- Tag names are sent and returned as they are: `vip_customer` stays
  `vip_customer`.

## Creating threads, counters, CRM contact, bot handover

| Thread method | Service method | Endpoint |
| --- | --- | --- |
| — | `createThread({ direct: { member } })` → `IThread` | `POST /v1/threads` |
| — | `fetchCounters({ types? })` | `GET /v1/threads/counters` |
| — | `fetchUnreadSummary()` | `GET /v1/threads/unread` |
| `thread.setCrmContact(crmContactId)` | `setCrmContact(threadId, crmContactId)` | `PUT /v1/threads/{id}/crm_contact` |
| `thread.takeOverFromBot()` | `takeOverFromBot(threadId)` | `POST /v1/threads/{id}/bot/takeover` |
| `thread.handBackToBot()` | `handBackToBot(threadId)` | `POST /v1/threads/{id}/bot/handback` |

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
