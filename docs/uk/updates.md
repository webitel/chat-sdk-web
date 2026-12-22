<!-- source: docs/updates.md sha256:22dbe47c9f18 -->
[English](../updates.md) | Українська

# Оновлення (надолуження пропущеного)

[Таймлайн треду](timeline.md) надолужує пропущене сам. Використовуйте
`fetchUpdates` напряму, коли тримаєте стан самостійно.

`POST /v1/updates` повертає, що змінилося в тредах поточного користувача від
певного курсора. Використовуйте його замість повторного завантаження всіх
тредів, коли сокет пропустив події: після `onReconnected`, за `Resync` або
коли `Connected` повідомляє `updatesCursor`, відмінний від збереженого вами
(вміст курсорів непрозорий: не розбирайте його).

```ts
import { createUpdatesService } from '@webitel/chat-web-sdk';

const updatesService = createUpdatesService(serviceConfig);

const { cursor, resync, threads } =
	await updatesService.fetchUpdates(savedCursor);
savedCursor = cursor;
```

- **`cursor`**: передайте його в наступний виклик. Починайте з
  `updatesCursor` від `fetchThreads()` (або зі сторінки історії): без курсора
  відповідь завжди `resync: true`. Події сокета теж несуть найновіший курсор
  (`updatesCursor`), тож оновлюйте його і з них.
- **`resync: true`**: курсор був порожній, непридатний або відстав більш ніж
  на 1000 змін. Перезавантажте список тредів і продовжуйте з отриманого
  `cursor`.
- **`threads`**: лише треди, які змінилися. Кожен запис
  (`UpdatesThreadChanges`) має:

| Поле                                    | Що змінилося                                                                                                              |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `threadId`                              | тред                                                                                                                      |
| `dialog`                                | сам тред як `IThread`, коли він новий для поточного користувача або змінився (без `lastMsg`: використовуйте `topMessage`) |
| `messages`                              | нові або відредаговані повідомлення як `IMessage` (з `threadId`, тож `markRead()` працює)                                 |
| `topMessage`                            | останнє повідомлення як `IMessage`                                                                                        |
| `deletedMessageIds` / `deletedMessages` | видалені повідомлення; краще брати `deletedMessages` (`deletedAt`, `deletedBy`, `replacedBy`, як у `MessageDeleted`)      |
| `readStates`                            | `readUpToSeq` / `deliveredUpToSeq` учасників                                                                              |
| `memberChanges`                         | додані або вилучені учасники                                                                                              |
| `tags`                                  | теги поточного користувача на треді (`items`)                                                                             |
| `unreadCount`                           | непрочитані повідомлення поточного користувача                                                                            |
| `left`                                  | поточний користувач залишив тред                                                                                          |

Як і в решті REST API, поля int64 (`seq`, `unreadCount`, часові мітки) —
рядки. Змінні треду та `metadata` повідомлень копіюються як надіслано; регістр
назв тегів та id не перетворюється.
