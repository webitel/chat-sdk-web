<!-- source: docs/threads.md sha256:8154b90d4500 -->
[English](../threads.md) | Українська

# Треди

Дії з тредом є на самому треді (`IThread` із `fetchThreads` чи
`fetchThread`; `ISocketThread` із події сокета `ThreadCreated`) і на сервісі,
який приймає id треду.

```ts
import { createThreadsService } from '@webitel/chat-web-sdk';

const threadsService = createThreadsService(serviceConfig);
```

- [Списки та завантаження](#списки-та-завантаження)
- [Учасники й передача](#учасники-й-передача)
- [Змінні](#змінні)
- [Треди, які користувач залишив](#треди-які-користувач-залишив)
- [Теги](#теги)
- [Створення тредів, лічильники, CRM-контакт, передача від бота](#створення-тредів-лічильники-crm-контакт-передача-від-бота)
- [Перегляд і дозволи учасників](#перегляд-і-дозволи-учасників)

Надсилання та історія теж є на треді: див. [повідомлення](messages.md).

## Списки та завантаження

```ts
const { items, next } = await threadsService.fetchThreads({
	page: 1,
	size: 30,
	unread: true,
});

const thread = await threadsService.fetchThread(threadId);
```

| Параметр `fetchThreads` |                                                                                                        |
| ----------------------- | ------------------------------------------------------------------------------------------------------ |
| `page`, `size`, `sort`  | пагінація; `next` у відповіді каже, що є ще сторінка                                                   |
| `q`                     | текст пошуку                                                                                           |
| `types`                 | `DIRECT` / `GROUP` / `CHANNEL`                                                                         |
| `ids`, `contactIds`     | лише ці треди або треди з цими контактами                                                              |
| `unread`                | лише треди з непрочитаними повідомленнями                                                              |
| `tags`, `excludeTags`   | [теги](#теги) поточного користувача, наприклад `excludeTags: [ThreadTag.Snoozed]` для основної вкладки |
| `fields`                | повернути лише ці поля                                                                                 |

Елементи — `IThread`, де `members` — це `IThreadMember`. Нові треди надходять
із сокета подією `ThreadCreated` як `ISocketThread`: дії треду плюс кілька
полів, які надсилає сокет (`members` як піри, `createdAt` в Unix ms; без
`lastMsg` та `unreadCount` — заради них завантажте тред). `MemberAdded` /
`MemberLeft` із власним `contactId` поточного користувача повідомляють, що
він приєднався до треду або залишив його.

## Учасники й передача

| Метод                                                       | Метод сервісу                    | Ендпоінт                                     |
| ----------------------------------------------------------- | -------------------------------- | -------------------------------------------- |
| `thread.addMember({ contact, role })`                       | `addMember(threadId, params)`    | `POST /v1/threads/{id}/members`              |
| `thread.removeMember({ id })` / `member.removeFromThread()` | `removeMember(threadId, params)` | `DELETE /v1/threads/{id}/members/{memberId}` |
| `thread.transfer({ contact, role })`                        | `transfer(threadId, params)`     | `POST /v1/threads/{id}/transfer`             |

- `contact` — IM-контакт, якого додають (`{ sub, iss }`), `role` —
  `ThreadMemberRole`.
- **Передача** однією операцією додає контакт і вилучає поточного
  користувача: так розмову передають колезі.
- Кожен учасник отримує `MemberAdded` / `MemberLeft`. У треді також з'являється
  повідомлення `system` (`member_added`, `member_removed` або `transferred`),
  тож зміну видно в історії та в [таймлайні](timeline.md).

## Змінні

Змінні треду — це дані «ключ/значення», прикріплені до треду, наприклад
флоу-схемою або ботом.

| Метод                                                  | Метод сервісу                                   | Ендпоінт                                  |
| ------------------------------------------------------ | ----------------------------------------------- | ----------------------------------------- |
| `thread.locateVariables()`                             | `locateVariables(threadId)`                     | `GET /v1/threads/{id}/variables`          |
| `thread.setVariables({ variables: [{ key, value }] })` | `setVariables(threadId, params)`                | `POST /v1/threads/{id}/variables`         |
| `thread.flushVariables({ keys })`                      | `flushVariables(threadId, params)`              | `DELETE /v1/threads/{id}/variables/flush` |
| —                                                      | `searchVariables({ threadIds?, page?, size? })` | `GET /v1/variables`                       |

- `setVariables` перезаписує наявні ключі й додає решту; `flushVariables`
  видаляє вказані ключі. Обидва повертають змінні треду після зміни.
- Назви та значення надсилаються й повертаються як є, без перетворення
  регістру.
- Зміни надходять у сокет як `VariableSet` / `VariableFlush`, де не вказано,
  який це тред: завантажте змінні, які показуєте, повторно.

## Треди, які користувач залишив

Тред, який поточний користувач залишив, — це `ILeftThread`: його дані та
`fetchMessageHistory()`, без нічого, що його змінює.

```ts
const { items, next } = await threadsService.searchLeft({
	page: 1,
	size: 30,
});

// one thread by id; null when the caller never left it
const left = await threadsService.findLeftThread(threadId);
```

Бекенд повертає по одному елементу на кожен завершений період участі
користувача: `id` — це тред (з `thread_id`), `membershipId` — період.
`findLeftThread` запитує в `searchLeft` лише цей тред (`ids`): окремого
виклику для одного залишеного треду шлюз не має. `queue` — черга, через яку
користувач отримав тред, якщо вона відома бекенду.
`createLeftThread(raw, { serviceConfig })` загортає сирі дані, які у вас уже є.

## Теги

Теги належать самому користувачеві: інші учасники їх не бачать. Кожна зміна
надходить в інші його сесії як `ThreadTagsChanged` із повним поточним набором.

| Метод треду             | Метод сервісу                  | Ендпоінт                             |
| ----------------------- | ------------------------------ | ------------------------------------ |
| `thread.snooze()`       | `snooze(threadId)`             | `POST /v1/threads/{id}/snooze`       |
| `thread.unsnooze()`     | `unsnooze(threadId)`           | `DELETE /v1/threads/{id}/snooze`     |
| `thread.addTag(tag)`    | `addTag(threadId, tag)`        | `POST /v1/threads/{id}/tags`         |
| `thread.removeTag(tag)` | `removeTag(threadId, tag)`     | `DELETE /v1/threads/{id}/tags/{tag}` |
| —                       | `removeTagById(tagId)`         | `DELETE /v1/tags/{id}`               |
| —                       | `searchTags({ page?, size? })` | `GET /v1/tags`                       |

- **Відкладання** (snooze) — це тег `snoozed` (`ThreadTag.Snoozed`): тред
  переходить на вкладку Snoozed поточного користувача й сам повертається, коли
  в нього пише хтось інший або коли користувач залишає тред. Обидва виклики
  успішні, навіть якщо змінювати нічого.
- `addTag` повертає збережений тег (`{ id, tag, threadId, createdAt }`);
  `removeTagById` приймає цей `id`. `removeTag` працює за назвою, кодує її для
  URL і успішний, навіть коли такого тегу немає.
- `searchTags` повертає назви тегів, які використовує користувач
  (`{ tags, next }`), наприклад для автодоповнення. Фільтруйте треди за
  тегами через `fetchThreads({ tags, excludeTags })`.
- Назви тегів надсилаються й повертаються як є: в ендпоінтах тегів, у фільтрі
  `fetchThreads` і в `tags` треду. `vipCustomer` лишається `vipCustomer`,
  `vip_customer` лишається `vip_customer`.

## Створення тредів, лічильники, CRM-контакт, передача від бота

| Метод треду                          | Метод сервісу                                      | Ендпоінт                             |
| ------------------------------------ | -------------------------------------------------- | ------------------------------------ |
| —                                    | `createThread({ direct: { member } })` → `IThread` | `POST /v1/threads`                   |
| —                                    | `fetchCounters({ types? })`                        | `GET /v1/threads/counters`           |
| —                                    | `fetchUnreadSummary()`                             | `GET /v1/threads/unread`             |
| `thread.setCrmContact(crmContactId)` | `setCrmContact(threadId, crmContactId)`            | `PUT /v1/threads/{id}/crm_contact`   |
| `thread.takeOverFromBot()`           | `takeOverFromBot(threadId)`                        | `POST /v1/threads/{id}/bot/takeover` |
| `thread.handBackToBot()`             | `handBackToBot(threadId)`                          | `POST /v1/threads/{id}/bot/handback` |

- **`createThread`** відкриває прямий тред, де другий учасник —
  `direct.member` (`{ sub, iss }` IM-контакту). Учасники отримують
  `ThreadCreated`.
- **`fetchCounters`** повертає `{ all, active, snoozed }`, кожен у вигляді
  `{ total, unreadChats }`: вкладки панелі чатів. `types` обмежує підрахунок
  тредами `DIRECT` / `GROUP` / `CHANNEL`.
- **`fetchUnreadSummary`** повертає `{ unreadChats, unreadMessages }` для
  поточного користувача; `unreadMessages` — рядок int64.
- **`setCrmContact`** зберігає CRM-контакт, який оператор обрав для треду;
  `''` очищає його. Саме зв'язування IM-контакту з CRM-контактом виконується
  в CRM API.
- **Передача від бота**: `takeOverFromBot` передає розмову від бота треду
  операторові; `handBackToBot` повертає її, а оператор лишається в треді.

## Перегляд і дозволи учасників

**Перегляд** (preview) дає контакту тимчасовий доступ до треду на читання, не
роблячи його учасником.

| Метод                                                                     | Метод сервісу                                         | Ендпоінт                                                |
| ------------------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------- |
| `thread.givePreview({ contact, durationMs? })`                            | `givePreview(threadId, params)`                       | `POST /v1/threads/{id}/preview`                         |
| `thread.removeFromPreview({ contact })`                                   | `removeFromPreview(threadId, params)`                 | `POST /v1/threads/{id}/preview/remove`                  |
| `thread.upgradePreviewToFullMember({ contact, role? })` → `IThreadMember` | `upgradePreviewToFullMember(threadId, params)`        | `POST /v1/threads/{id}/preview/upgrade`                 |
| `member.fetchPermissions()`                                               | `fetchMemberPermissions(threadId, memberId)`          | `GET /v1/threads/{id}/members/{memberId}/permissions`   |
| `member.updatePermissions({ canSendMessages?, … })`                       | `updateMemberPermissions(threadId, memberId, update)` | `PATCH /v1/threads/{id}/members/{memberId}/permissions` |

- `durationMs` рахується від поточного моменту і є рядком int64. Якщо перегляд
  ще активний, повторне надання його подовжує. У відповіді `preview` має
  `expiresAt`.
- **Підвищення** (upgrade) одним кроком скасовує перегляд і додає контакт як
  учасника (типову `role` задає сервер), повертаючи нового учасника.
- **Дозволи** — це прапорці: `canSendMessages`, `canAddMembers`,
  `canRemoveMembers`, `canChangeMembersPermissions`, `canChangeThreadInfo`,
  `canDeleteMessages`. `updatePermissions` змінює лише передані прапорці й
  повертає дозволи учасника після зміни. Шлюз приймає їх як query-параметри;
  SDK так їх і надсилає.
