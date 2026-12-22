<!-- source: README.md sha256:6f2a7cbd2404 -->
[English](../../README.md) | Українська

# `@webitel/chat-web-sdk`

> **Бета:** SDK перебуває в стадії бета. API та поведінка можуть змінюватися між релізами: у продакшені фіксуйте версію, а перед оновленням переглядайте changelog.

Чати Webitel у браузері: REST API IM-шлюзу у вигляді типізованих сервісів і
сутностей, його WebSocket із типізованими подіями та автоматичним
перепідключенням, а також готові стори, які підтримують в актуальному стані
повідомлення треду, індикатор набору тексту та список тредів.

## Встановлення

```bash
npm install @webitel/chat-web-sdk
```

Лише ESM. Працює в браузерах і в Node 22+ (використовує глобальний `WebSocket`).

Посібники описують гілку `main`. Те, що в [changelog](../../CHANGELOG.md)
перелічено в розділі **Unreleased** (таймлайн треду, набір тексту, прев'ю
тредів, підтвердження доставки, …), ще не опубліковано в npm.

## Швидкий старт

```ts
import {
	ChatsSocketMessage,
	createChatsSocketClient,
	createServiceConfig,
	createSocketConfig,
	createThreadsService,
	createThreadTimeline,
	type IThread,
	ThreadTag,
} from '@webitel/chat-web-sdk';

// 1. configs: one for REST, one for the socket
const serviceConfig = createServiceConfig({
	baseUrl: 'https://your-host/api',
	accessToken: () => auth.token, // a getter picks up refreshed tokens
});
const socket = createChatsSocketClient({
	socketConfig: createSocketConfig({
		baseUrl: 'wss://your-host/chat/ws',
		accessToken: () => auth.token,
	}),
	serviceConfig,
});

// 2. live events; it reconnects by itself until disconnect()
socket.onMessage(ChatsSocketMessage.ThreadCreated, (data) => {
	const thread = data as IThread; // payloads arrive as `unknown`; docs/socket.md lists each type
	/* add it to the list */
});
await socket.connect();

// 3. REST: services return entities with their own methods
const threadsService = createThreadsService(serviceConfig);
const { items: threads } = await threadsService.fetchThreads({
	excludeTags: [
		ThreadTag.Snoozed,
	],
});

// 4. an open thread's messages, kept current from history, events and your actions
// (pass `self: (await getAccount()).contact` too, for which messages are mine and ✓ / ✓✓)
const timeline = createThreadTimeline({
	thread: threads[0],
	socket,
});
timeline.subscribe(() => render(timeline.getSnapshot().messages));
await timeline.load();
await timeline.send({
	body: 'Hello',
});

// when done
timeline.dispose();
await socket.disconnect();
```

## Посібники

| Посібник                                        | Про що                                                                                                                                                                                                                                    |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Огляд: що й коли використовувати](overview.md) | **почніть звідси**: як частини поєднуються, що обрати для UI чату, власного стору, бейджа чи скриптів; порівняння інструментів, які перетинаються                                                                                         |
| [Налаштування та домовленості](setup.md)        | конфіги й токени, сутності та сервіси, форма даних, пагінація, помилки, акаунт і контакти                                                                                                                                                 |
| [Сокет](socket.md)                              | події, стани з'єднання та об'єкт з'єднання, перепідключення, надолуження пропущеного, токени, офлайн / онлайн, повернення на вкладку, підтвердження доставки, відписка, помилки                                                           |
| [Таймлайн треду](timeline.md)                   | `createThreadTimeline`: статус доставки та прочитання, хто автор повідомлення, дії; системні повідомлення; набір тексту в треді та у списку тредів; прев'ю тредів; використання в React / Vue; чисті функції оновлення для власного стору |
| [Треди](threads.md)                             | списки, учасники й передача, змінні, залишені треди, теги та відкладання, лічильники, передача від бота й назад, перегляд і дозволи                                                                                                       |
| [Повідомлення](messages.md)                     | надсилання тексту й файлів, відповіді та повторні спроби, уже завантажені файли, гортання історії, редагування / видалення / реакції / прочитання, набір тексту, інтерактивні кнопки та інші види повідомлень, пересилання, пошук         |
| [Оновлення](updates.md)                         | як за допомогою `fetchUpdates` надолужити те, що пропустив сокет                                                                                                                                                                          |

Архітектурні рішення записано в [docs/adr](../adr) (англійською).
Робочий застосунок на Vue: [examples/vue](../../examples/vue).
Зміни в кожному релізі: [CHANGELOG.md](../../CHANGELOG.md).
Усе, що експортує пакет: [src/index.ts](../../src/index.ts).

## Про переклад

Джерело істини — англійські документи. Якщо переклад розходиться з
оригіналом, правильним є оригінал.

- Спершу змінюйте англійський файл, потім переклад із такою самою назвою в
  `docs/uk/`. Окремо переклад не змінюйте, хіба що виправляєте сам переклад.
- Блоки коду, назви API та подій не перекладаємо: вони мають збігатися з
  оригіналом.
- Оновивши переклад, виконайте `npm run docs:uk:sync -- timeline.md` (назва
  вашого файлу): команда запише в нього хеш оригіналу. `npm run docs:uk:check`
  показує переклади, які відстали; CI показує те саме як попередження.

### Словничок

| Англійською      | У перекладі                                                         |
| ---------------- | ------------------------------------------------------------------- |
| thread           | тред: розмова з її учасниками та повідомленнями                     |
| timeline         | таймлайн: стор повідомлень одного треду                             |
| entity / service | сутність / сервіс                                                   |
| snapshot         | знімок стану                                                        |
| store            | стор                                                                |
| cursor           | курсор                                                              |
| peer             | пір: той, кому можна написати (тред або контакт)                    |
| catch up         | надолужити пропущене                                                |
| ack              | підтвердження доставки                                              |
| drop             | обрив з'єднання                                                     |
| tombstone        | заглушка на місці видаленого повідомлення                           |
| optimistic send  | оптимістичне надсилання: повідомлення видно ще до відповіді сервера |
| read position    | позиція прочитання                                                  |
| thread preview   | прев'ю треду: дані для рядка у списку тредів                        |
| preview (доступ) | перегляд: тимчасовий доступ до треду лише для читання               |
| contact centre   | контакт-центр                                                       |
