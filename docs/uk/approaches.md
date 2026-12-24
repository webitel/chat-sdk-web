[English](../approaches.md) | Українська

# Три підходи

Є три способи будувати на SDK. Різниця між ними в одному: **хто тримає стан**
розмови.

| Підхід | З чим ви працюєте | Хто тримає стан | Типовий застосунок |
| --- | --- | --- | --- |
| [1. Таймлайн](#підхід-1-таймлайн) | готові стори: `createThreadTimeline`, `createThreadPreviews`, `createThreadTyping` | SDK | UI чату |
| [2. Класи](#підхід-2-класи) | об'єкти з методами: `thread.sendMessage()`, `message.edit()` | ваш застосунок | UI чату на власному сторі |
| [3. Ендпоінти сервісів](#підхід-3-ендпоінти-сервісів) | функції, які приймають id: `messagesService.editMessage(id, …)` | ніхто: запит, відповідь | скрипти, інтеграції, лічильники |

Не впевнені, який ваш: [як обрати підхід](overview.md#як-обрати-підхід). Якщо ви
робите екран чату і не маєте причин діяти інакше, беріть підхід 1.

- [Що спільного в усіх трьох](#що-спільного-в-усіх-трьох)
- [Підхід 1: таймлайн](#підхід-1-таймлайн)
- [Підхід 2: класи](#підхід-2-класи)
- [Підхід 3: ендпоінти сервісів](#підхід-3-ендпоінти-сервісів)
- [Одне завдання в кожному підході](#одне-завдання-в-кожному-підході)
- [Яка форма повідомлення](#яка-форма-повідомлення)
- [Поєднання підходів](#поєднання-підходів)

## Що спільного в усіх трьох

Конфіг REST потрібен завжди. Сокет потрібен підходам 1 і 2; у підході 3 — лише
якщо ви реагуєте на події.

```ts
import {
	createChatsSocketClient,
	createServiceConfig,
	createSocketConfig,
} from '@webitel/chat-web-sdk';

const serviceConfig = createServiceConfig({
	baseUrl: 'https://your-host/api',
	accessToken: () => auth.token,
});

// one socket for the whole app
const socket = createChatsSocketClient({
	socketConfig: createSocketConfig({
		baseUrl: 'wss://your-host/chat/ws',
		accessToken: () => auth.token,
	}),
	serviceConfig,
});
await socket.connect();
```

Приклади нижче використовують ці `serviceConfig` і `socket`. Докладніше:
[налаштування](setup.md#конфіги), [сокет](socket.md#швидкий-старт).

## Підхід 1: таймлайн

SDK тримає повідомлення відкритого треду і повідомляє, коли вони змінилися. Ви
показуєте знімок стану і викликаєте дії.

**Беріть, коли** людина читає й пише в розмові на екрані, а повідомлення можуть
жити поза вашим стором.

**Не беріть, коли** повідомлення мають жити у вашому сторі чи моделі (підхід 2)
або розмови на екрані немає (підхід 3).

### Приклад: відкрита розмова

```ts
import {
	createAccountService,
	createThreadsService,
	createThreadTimeline,
	getMessageDelivery,
} from '@webitel/chat-web-sdk';

const { contact: self } = await createAccountService(serviceConfig).getAccount();
const thread = await createThreadsService(serviceConfig).fetchThread(threadId);

const timeline = createThreadTimeline({ thread, socket, self });
const stop = timeline.subscribe(() => {
	const snapshot = timeline.getSnapshot();
	render(snapshot.messages, (message) => getMessageDelivery(snapshot, message)); // ✓ / ✓✓
});
await timeline.load();

// actions: the snapshot updates by itself
await timeline.send({ body: 'Hello' });
await timeline.edit(messageId, 'Hello there');
await timeline.markRead();

// when the thread closes
stop();
timeline.dispose();
```

### Приклад: список тредів поруч

По одному на весь застосунок, а не на тред:

```ts
import {
	createThreadPreviews,
	createThreadsService,
	createTypingTracker,
	THREAD_PREVIEW_FIELDS,
} from '@webitel/chat-web-sdk';

const threadsService = createThreadsService(serviceConfig);
const previews = createThreadPreviews({ socket, self, threadsService, counters: true });
const tracker = createTypingTracker({ socket });

const { items } = await threadsService.fetchThreads({
	size: 30,
	fields: [...THREAD_PREVIEW_FIELDS],
});
previews.seed(items);
previews.subscribe(() => renderList(previews.getSnapshot()));
```

Передайте обидва відкритому треду: `previews` — у `createThreadTimeline`, щоб
прочитання там очищало рядок, а `tracker` — у `createThreadTyping`.

### Що SDK робить за вас

- історія та її гортання;
- кожна подія сокета для цього треду;
- оптимістичне надсилання, невдачі та повторні спроби;
- надолуження після обриву;
- підтвердження доставки для завантажених ним повідомлень.

### Що вам не потрібно

- **`fetchUpdates` і посібник [оновлення](updates.md)**: таймлайн надолужує
  пропущене сам.

- **Функції оновлення** (`applySocketEvent`, …): їх викликає таймлайн.

- **`message.edit()`, `thread.sendMessage()` для відкритого треду**: вони
  працюють, але таймлайн не бачить їхньої відповіді. Викликайте ту саму дію на
  таймлайні.

Власні методи треду лишаються потрібними для всього, що не є повідомленням:
учасники, теги, змінні ([треди](threads.md)).

**Далі читайте:** [таймлайн](timeline.md), потім [треди](threads.md). Робочий
застосунок, побудований так: [приклад на Vue](../../examples/vue/README.md).

## Підхід 2: класи

REST і сокет дають вам об'єкти (`IThread`, `IMessage`, `IContact`; в інших
посібниках вони звуться **сутностями**). Кожен має методи, які діють на нього,
тож id передавати не треба. Стан тримаєте ви.

**Беріть, коли** застосунок уже зберігає дані у сторі (Pinia, Redux, Zustand)
або має власну модель повідомлень, і чат теж має жити там.

**Не беріть, коли** вам потрібен просто робочий екран чату: ви вручну напишете
те, що підхід 1 уже робить.

### Приклад: дії з об'єктами

```ts
import {
	ChatsSocketMessage,
	createThreadsService,
	type ISocketMessage,
} from '@webitel/chat-web-sdk';

const thread = await createThreadsService(serviceConfig).fetchThread(threadId);

await thread.sendMessage({ body: 'Hello' });
await thread.addTag('vip');

const { items } = await thread.fetchMessageHistory({ size: 50 });
await items[0].react('👍');

socket.onMessage(ChatsSocketMessage.ThreadMessage, (data) => {
	const message = data as ISocketMessage; // has methods too
	if (message.threadId === thread.id) void message.markRead();
});
```

Метод надсилає запит і повертає відповідь. Він **не змінює об'єкт**: після
`message.edit('new')` у `message.body` досі старий текст. Оновлюйте свій стан із
відповіді або з події сокета.

### Приклад: відкрита розмова у вашому сторі

Не пишіть правила злиття самі: SDK експортує їх як чисті **функції оновлення**,
які приймають стан і повертають новий. З них же побудовано таймлайн.

```ts
import {
	applyActionResult,
	applyHistoryPage,
	applyReadStates,
	applySocketEvent,
	applyUpdates,
	ChatsSocketMessage,
	createThreadsService,
	createTimelineState,
	createUpdatesService,
	type IMessage,
	type ThreadTimelineState,
	TimelineAction,
	type TimelineSocketEvent,
	toChatMessage,
} from '@webitel/chat-web-sdk';

const thread = await createThreadsService(serviceConfig).fetchThread(threadId);
const updatesService = createUpdatesService(serviceConfig);

// your store: here a variable, in your app a Pinia / Redux / Zustand state
let state = applyReadStates(createTimelineState(thread.id), thread.readStates ?? []);
let cursor: string | undefined;
const commit = (next: ThreadTimelineState) => {
	state = next;
	render(state.messages);
};

// 1. live events
const events = [
	ChatsSocketMessage.ThreadMessage,
	ChatsSocketMessage.MessageEdited,
	ChatsSocketMessage.MessageDeleted,
	ChatsSocketMessage.MessageReaction,
	ChatsSocketMessage.MessageStatus,
	ChatsSocketMessage.InteractiveCallback,
] as const;
const stops = events.map((name) =>
	socket.onMessage(name, (payload) => {
		cursor = (payload as { updatesCursor?: string }).updatesCursor ?? cursor;
		commit(applySocketEvent(state, { name, payload } as TimelineSocketEvent));
	}),
);

// 2. history
const loadNewest = async () => {
	const shownWhenRequested = state.messages;
	const page = await thread.fetchMessageHistory({ size: 50 });
	cursor = page.updatesCursor ?? cursor;
	const messages = page.items.map((item) => toChatMessage(item, { threadId: thread.id }));
	commit(
		applyHistoryPage(state, messages, {
			replace: true,
			hasOlder: Boolean(page.nextCursor?.id),
			shownWhenRequested,
		}),
	);
};

// 3. what the socket missed
const catchUp = async () => {
	const updates = await updatesService.fetchUpdates(cursor);
	cursor = updates.cursor ?? cursor;
	if (updates.resync) return loadNewest();
	commit(updates.threads.reduce(applyUpdates, state));
};
stops.push(socket.onReconnected(() => void catchUp()));

// 4. your own actions, from their response
const edit = async (message: IMessage, body: string) => {
	const response = await message.edit(body);
	commit(
		applyActionResult(state, {
			action: TimelineAction.Edit,
			messageId: message.id,
			body,
			response,
		}),
	);
};

await loadNewest();

// when the thread closes
for (const stop of stops) stop();
```

### Що ви пишете самі

- **Завантаження та гортання**: `fetchMessageHistory` і коли його викликати.

- **Надолуження**: зберігати курсор і викликати `fetchUpdates`
  ([оновлення](updates.md)), також за подією сокета `Resync`.

- **Оптимістичне надсилання**: показати повідомлення самостійно і зіставити його
  за `sendId`. Без цього воно з'явиться, коли із сокета надійде `ThreadMessage`,
  відправникові теж.

- **Підтвердження доставки** для завантажених повідомлень:
  `socket.ack({ threadId, seq })` ([сокет](socket.md#підтвердження-доставки)).
  Живі сокет підтверджує сам.

- **Обробка помилок**: у прикладі її пропущено.

### Що вам не потрібно

- **`createThreadTimeline`**: він тримав би другу копію вашого стану.

`createThreadPreviews` і `createTypingTracker` для списку тредів годяться й тут,
якщо список не мусить жити у вашому сторі.

**Далі читайте:** [сутності та сервіси](setup.md#сутності-та-сервіси),
[повідомлення](messages.md), [функції оновлення](timeline.md#власний-стор-функції-оновлення),
[оновлення](updates.md).

## Підхід 3: ендпоінти сервісів

Кожен метод сервісу — це один запит до шлюзу: передаєте id, отримуєте відповідь.
Між викликами нічого не зберігається.

**Беріть, коли** живої розмови на екрані немає: скрипт, інтеграція на Node,
адмінка, кнопка «надіслати повідомлення» на іншій сторінці, бейдж непрочитаних,
пошук чи аудит.

**Не беріть, коли** повідомлення мають оновлюватися наживо: зрештою ви збудуєте
підхід 2.

### Приклад: разові дії за id

```ts
import { createMessagesService, createThreadsService } from '@webitel/chat-web-sdk';

const threadsService = createThreadsService(serviceConfig);
const messagesService = createMessagesService(serviceConfig);

await messagesService.sendTextMessage({ to: { threadId }, body: 'Your order is ready' });
await messagesService.editMessage(messageId, { body: 'Your order is on its way' });
await messagesService.setReaction(messageId, { emoji: '👍' });
await threadsService.addTag(threadId, 'vip');

const { items } = await messagesService.fetchMessageHistory(threadId, { size: 50 });
const found = await messagesService.searchMessages({ q: 'invoice' });
```

### Приклад: бейдж непрочитаних

Сокет лише каже, що щось змінилося; числа дає сервіс:

```ts
import { ChatsSocketMessage, createThreadsService } from '@webitel/chat-web-sdk';

const threadsService = createThreadsService(serviceConfig);
const refresh = async () => {
	const { unreadChats } = await threadsService.fetchUnreadSummary();
	renderBadge(unreadChats);
};

await refresh();
socket.onMessage(ChatsSocketMessage.ThreadMessage, () => void refresh());
socket.onMessage(ChatsSocketMessage.MessageStatus, () => void refresh());
socket.onReconnected(() => void refresh());
```

В акаунті з великим потоком повідомлень обмежте частоту `refresh` (debounce).

### Що вам не потрібно

- таймлайн, прев'ю, стори набору тексту та функції оновлення;

- `fetchUpdates`: натомість запитайте поточні дані ще раз;

- сокет, якщо ви не реагуєте на події. У Node для нього потрібна версія 22+.

Сервіси повертають ті самі об'єкти, що й у підході 2, тож `items[0].edit('…')`
працює і тут. Метод сервісу беріть, коли маєте лише id.

**Далі читайте:** [налаштування](setup.md), потім колонки «Метод сервісу» в
[тредах](threads.md) і [повідомленнях](messages.md).

## Одне завдання в кожному підході

| Завдання | 1. Таймлайн | 2. Класи | 3. Ендпоінти сервісів |
| --- | --- | --- | --- |
| Показати повідомлення | `timeline.load()`, `getSnapshot().messages` | `thread.fetchMessageHistory()` + `applyHistoryPage` | `messagesService.fetchMessageHistory(threadId)` |
| Старіші повідомлення | `timeline.loadOlder()` | те саме, з `cursorId` | те саме, з `cursorId` |
| Живі оновлення | само | події сокета + `applySocketEvent` | — |
| Надіслати текст | `timeline.send({ body })` | `thread.sendMessage({ body })` | `messagesService.sendTextMessage({ to, body })` |
| Редагувати | `timeline.edit(id, body)` | `message.edit(body)` | `messagesService.editMessage(id, { body })` |
| Видалити | `timeline.delete(id)` | `message.delete()` | `messagesService.deleteMessages(ids)` |
| Відреагувати | `timeline.react(id, emoji)` | `message.react(emoji)` | `messagesService.setReaction(id, { emoji })` |
| Позначити прочитаним | `timeline.markRead()`: до найновішого повідомлення, двічі не надсилається | `thread.markRead({ upToSeq })` або `message.markRead()` | `messagesService.markRead(threadId, { upToSeq })` |
| Повторити невдале надсилання | `timeline.retry(id)` | `thread.sendMessage({ …, retryOf })`, або без `retryOf`, якщо сервер повідомлення не отримав | те саме, через `messagesService.sendTextMessage` |
| Набір тексту | `createThreadTyping`: сам обмежує частоту `notifyTyping()` | `thread.sendTyping()`: обмежуйте приблизно до одного разу на 4 секунди | `messagesService.sendTyping(threadId)` |
| Надолужити після обриву | само | `fetchUpdates` + `applyUpdates` | запитати дані ще раз |
| Список тредів | `createThreadPreviews` | `fetchThreads` + події сокета | `threadsService.fetchThreads()` |
| Учасники, теги, змінні | `thread.addTag(…)`: як у підході 2 | `thread.addTag(…)` | `threadsService.addTag(threadId, …)` |

Дія йде до того самого ендпоінта в кожній колонці; різниться лише те, що
відбувається навколо запиту. Позиція прочитання рухається тільки вперед, хоч
який виклик ви використаєте.

Набір тексту — окремий стор, а не частина таймлайна:
[чому](timeline.md#чому-набір-тексту-не-є-частиною-таймлайна).

## Яка форма повідомлення

| Форма | Звідки | Має методи | Час і `seq` | Підхід |
| --- | --- | --- | --- | --- |
| `ChatMessage` | таймлайн, `toChatMessage` | ні, лише дані | числа | 1; 2 — для того, що ви зберігаєте й показуєте |
| `IMessage` | історія, пошук, `fetchUpdates` | так | рядки (REST int64) | 2, 3 |
| `ISocketMessage` | події `ThreadMessage` | так | числа | 2 |

Якщо ви тримаєте в одному списку повідомлення і з історії, і з сокета, спершу
перетворіть їх на `ChatMessage`.

## Поєднання підходів

Підходи — це шари одного SDK зі спільними конфігом і сокетом, тож застосунок
може використовувати кілька. Правило: **у кожного треду на екрані один власник
стану**.

Можна:

- таймлайн для відкритого треду, а ендпоінти сервісів для пошуку чи бейджа
  непрочитаних в іншому місці;

- таймлайн для повідомлень, а власні методи треду для тегів і учасників;

- ваш стор для відкритого треду, а `createThreadPreviews` для списку.

Уникайте:

- таймлайна і власної копії тих самих повідомлень: вони розійдуться;

- `message.edit()` або `messagesService.editMessage()` у треді, який показує
  таймлайн: екран зміниться, лише якщо сервер надішле подію у відповідь.
  Використовуйте `timeline.edit()`.
