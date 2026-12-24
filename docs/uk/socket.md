[English](../socket.md) | Українська

# Сокет чатів

Події чату в реальному часі (нові, відредаговані й видалені повідомлення,
позначки прочитання, реакції, набір тексту, нові треди, зміни складу учасників)
надходять через один WebSocket на користувача.

`createChatsSocketClient` відкриває його, підтримує з'єднання і передає вам
типізовані події.

**Для якого підходу:**

| Підхід | Що тут потрібно |
| --- | --- |
| [1. Таймлайн](approaches.md#підхід-1-таймлайн) | [швидкий старт](#швидкий-старт), [опції](#опції), [об'єкт з'єднання](#зєднання-в-одному-обєкті). Надолуження і підтвердження завантажених повідомлень таймлайн робить сам |
| [2. Класи](approaches.md#підхід-2-класи) | увесь посібник |
| [3. Ендпоінти сервісів](approaches.md#підхід-3-ендпоінти-сервісів) | нічого, якщо ви не реагуєте на події; інакше [швидкий старт](#швидкий-старт) і [події](#події) |

- [Швидкий старт](#швидкий-старт)
- [Події](#події)
- [Опції](#опції)
- [Стани з'єднання](#стани-зєднання)
- [Перепідключення](#перепідключення)
- [Надолуження після перепідключення](#надолуження-після-перепідключення)
- [Токени доступу](#токени-доступу)
- [Браузер офлайн / онлайн](#браузер-офлайн--онлайн)
- [Повернення на вкладку](#повернення-на-вкладку)
- [Підтвердження доставки](#підтвердження-доставки)
- [Відписка](#відписка)
- [Помилки](#помилки)
- [Поширені запитання](#поширені-запитання)

## Швидкий старт

```ts
import {
	ChatsSocketMessage,
	createChatsSocketClient,
	createServiceConfig,
	createSocketConfig,
	type ISocketMessage,
} from '@webitel/chat-web-sdk';

const serviceConfig = createServiceConfig({
	baseUrl: 'https://your-host/api',
	accessToken: () => auth.token,
});

const socket = createChatsSocketClient({
	socketConfig: createSocketConfig({
		baseUrl: 'wss://your-host/chat/ws',
		accessToken: () => auth.token, // read again on every (re)connect
	}),
	serviceConfig,
});

socket.onMessage(ChatsSocketMessage.ThreadMessage, (data) => {
	const message = data as ISocketMessage;
	// render it
});

socket.onReconnected(() => {
	// the socket was down: fetch what you missed (see below)
});

await socket.connect();

// when the user logs out / the page no longer needs chats:
await socket.disconnect();
```

`connect()` виконується, коли сервер прийняв з'єднання (надіслав свій
`connectedEvent`), а не просто коли відкрився сокет.

## Події

Підписуйтеся через `socket.onMessage(ChatsSocketMessage.X, callback)`. Колбек
отримує дані як `unknown`: приведіть їх до типу з таблиці.

Поля даних у camelCase; названі нижче типи експортуються з кореня пакета
(`Connected`, `Disconnected` та `Error` — звичайні об'єкти).

| `ChatsSocketMessage` | Дані | Що означає | Що робити |
| --- | --- | --- | --- |
| `Connected` | `{ ok, connectionId, serverVersion, updatesCursor? }` | Сервер прийняв сокет. | `updatesCursor` збігається зі збереженим вами: нічого не пропущено; інакше надолужте через `fetchUpdates(savedCursor)` ([оновлення](updates.md)). |
| `Disconnected` | `{ code, reason, status }` | Сервер зараз закриє сокет. | Зазвичай нічого: клієнт перепідключається сам, якщо його не створено з `reconnect: false`. Він повторює спроби за будь-якого `status`: за `UNAUTHORIZED` переконайтеся, що гетер токена повертає свіжий токен; за `FORBIDDEN` / `EVICTED` викличте `disconnect()`, якщо цю сесію слід припинити. |
| `Resync` | `SocketResyncEventPayload` | Живі події цього з'єднання було втрачено. | Надолужте через `fetchUpdates(cursor)` (якщо курсора немає — зі збереженим вами); див. [оновлення](updates.md). |
| `ThreadMessage` | `ISocketMessage` | Нове повідомлення у формі сокета: `createdAt` в Unix ms, `type` як `text` / `image` / …. | Додайте його до його треду. Історія повертає `IMessage`: `toChatMessage` зводить обидва до однієї форми ([таймлайн](timeline.md)). |
| `MessageEdited` | `SocketMessageEditedEventPayload` | Змінився вміст повідомлення. | Замініть вміст повідомлення з цим `id`; старішу `version` ігноруйте. |
| `MessageDeleted` | `SocketMessageDeletedEventPayload` | Повідомлення видалено. | Приберіть повідомлення з цим `id`. Якщо є `replacedBy`, невдале повідомлення замінила його повторна спроба: приберіть його без заглушки. |
| `MessageStatus` | `SocketMessageStatusEventPayload` | Повідомлення `delivered` / `read` до `upToSeq`, або `messageId` має стан `failed`. | Оновіть статус цих повідомлень. |
| `MessageReaction` | `SocketMessageReactionEventPayload` | Змінилися реакції на повідомлення. | Замініть усю панель реакцій; `[]` означає, що їх не лишилося. |
| `Typing` | `SocketTypingEventPayload` | Хтось набирає текст. | Покажіть «…набирає текст», сховайте через `timeoutMs`. |
| `ThreadCreated` | `ISocketThread` | Створено тред, у якому є користувач, у формі сокета: `createdAt` в Unix ms, `members` як піри. | Додайте його до списку тредів; завантажте його заради `lastMsg`, `unreadCount` та решти. |
| `MemberAdded` / `MemberLeft` | `SocketMemberAddedEventPayload` / `SocketMemberLeftEventPayload` | Учасник приєднався до треду або залишив його; подію отримує кожен учасник. `contactId` — хто, `action` — `joined` / `left`. | Коли `contactId` — це сам користувач: додайте тред до списку або приберіть із нього. Інакше оновіть учасників треду. |
| `ThreadTagsChanged` | `SocketThreadTagsChangedEventPayload` | Змінилися власні теги користувача на треді (наприклад, відкладання). | Замініть теги, які тримаєте; `[]` означає, що їх немає. |
| `InteractiveCallback` | `SocketInteractiveCallbackEventPayload` | Учасник натиснув інтерактивну кнопку. | — |
| `VariableSet` / `VariableFlush` | `SocketVariablesEventPayload` | Змінні треду задано або видалено. Назви збережено як надіслано. | Сервер не каже, який це тред: завантажте змінні, які показуєте, повторно. |
| `Error` | `{ code, message, details }` | Помилка сервера або фрейм, який SDK не зміг розібрати чи не знає (`code: -1`). | За `code: -1` дивіться `details.cause`; `Unknown event:` означає, що треба оновити SDK. |

Більшість подій мають сторону надсилання в REST API: `message.edit()`,
`delete()`, `react()`, `markRead()`, `sendInteractiveCallback()`,
`thread.sendTyping()`, `addTag()` та інші.

Див. [повідомлення](messages.md) і [треди](threads.md); [оновлення](updates.md)
— це надолуження пропущеного.

Щоб повідомлення треду оновлювалися з усього цього самі, використовуйте
[таймлайн треду](timeline.md).

`Ack` і `Ping` зарезервовано: поточний сервер їх не надсилає.

Подія, якої цей SDK ще не знає, надходить підписникам `Error` як помилка розбору
(`code: -1`, `details.cause` починається з `Unknown event:`); щоб отримувати її,
оновіть SDK.

```ts
socket.onMessage(ChatsSocketMessage.MessageEdited, (data) => {
	const edit = data as SocketMessageEditedEventPayload;
	messages.replace(edit.id, edit.body);
});
```

## Опції

Усе, крім двох конфігів, необов'язкове.

| Опція | Типово | Що робить |
| --- | --- | --- |
| `socketConfig` | — | `createSocketConfig({ baseUrl, accessToken })`. `baseUrl` — URL `ws(s)` або шлях (`/im/ws`) на хості сторінки; `http(s)` відкривається як `ws(s)`. `accessToken` — рядок, гетер або асинхронний гетер. |
| `serviceConfig` | — | `createServiceConfig(...)`; потрібен, щоб перетворювати дані сокета на сутності SDK (`ISocketMessage`, `IThread`). |
| `reconnect` | увімкнено | `false` вимикає автоматичне перепідключення. `{ initialDelay, maxDelay }` налаштовує затримки (мс). Затримка, яка не є додатним числом, замінюється на типову. |
| `reconnect.initialDelay` | `1000` | Пауза перед першою повторною спробою після обриву. |
| `reconnect.maxDelay` | `30000` | Пауза подвоюється з кожною невдалою спробою, але не більше цього значення. |
| `connectTimeout` | `10000` | Спроба, яку сервер не прийняв за стільки мс, вважається невдалою (і повторюється). Враховує й час роботи гетера токена. `0` або `Infinity` вимикає обмеження; від'ємне значення чи `NaN` замінюється на типове. |
| `followBrowserNetwork` | `false` | Одразу реагувати на події браузера `offline` / `online`. Див. [нижче](#браузер-офлайн--онлайн). |
| `followPageVisibility` | `true` | Виконувати заплановану спробу, щойно вкладка знову стала видимою. Див. [нижче](#повернення-на-вкладку). |
| `ackDelivery` | `true` | Підтверджувати серверу кожне живе `ThreadMessage`, щоб воно вважалося доставленим. Див. [нижче](#підтвердження-доставки). |

## Стани з'єднання

`socket.connectionState` містить поточний стан; `onState(state, callback)`
викликається, коли клієнт у нього переходить, і отримує `{ previous }`.

| Стан | Значення |
| --- | --- |
| `idle` | Створено, ще не підключався. |
| `connecting` | Сокет відкривається. |
| `connected` | Сокет відкрито. (`connect()` ще чекає, поки сервер його прийме.) |
| `error` | Сокет повідомив про помилку; зазвичай далі йде `disconnected`. |
| `disconnected` | Сокета немає. Може бути запланована повторна спроба — залежить від того, чи ви викликали `disconnect()`. |

```ts
import { ChatsSocketConnectionStatus } from '@webitel/chat-web-sdk';

for (const state of Object.values(ChatsSocketConnectionStatus)) {
	socket.onState(state, () => {
		statusBadge.value = state;
	});
}
```

Обрив має вигляд `connected → disconnected → connecting → connected`.

- Коли сокет повідомляє про помилку (збій мережі, недоступний сервер), перед
  `disconnected` є ще `error`.

- Якщо сервер закрив з'єднання штатно або `followBrowserNetwork` помітив, що
  браузер офлайн, `error` немає.

- Невдала повторна спроба повторює `connecting → error → disconnected`.

### З'єднання в одному об'єкті

Для рядка статусу `getConnection()` / `onConnectionChange(callback)` дають стан
разом із тим, чого самі стани не кажуть: чи сервер уже прийняв токен і чи клієнт
зараз перепідключається сам.

Це новий об'єкт лише тоді, коли змінилося одне з його полів, тож він може бути
основою стору (`useSyncExternalStore`, `shallowRef` у Vue).

| Поле | Значення |
| --- | --- |
| `status` | описаний вище стан |
| `authenticated` | сервер прийняв сокет (`connectedEvent`); `connected` без нього — це «виконується вхід» |
| `reconnecting` | повторна спроба запланована або триває після обриву чи невдалого `connect()`; не після `disconnect()` |
| `attempt` | кількість спроб за поточний збій; 0, коли сервер відповів |
| `nextRetryAt` | Unix ms, коли виконається запланована спроба, поки вона запланована |

```ts
const label = ({ status, authenticated, reconnecting, nextRetryAt }: ChatsSocketConnection) => {
	if (authenticated) return 'Online';
	if (status === 'connected') return 'Signing in…';
	if (nextRetryAt) return `Reconnecting in ${Math.ceil((nextRetryAt - Date.now()) / 1000)} s`;
	if (reconnecting || status === 'connecting') return 'Connecting…';
	return 'Offline';
};

socket.onConnectionChange((connection) => {
	statusLine.value = label(connection);
});
```

Отримати сам токен (форма входу, капча, оновлення) — справа застосунку: клієнт
викликає гетер `accessToken` під час «входу», і якщо гетер кидає помилку, спроба
невдала.

## Перепідключення

Перепідключення **увімкнено типово**. Після обриву або невдалого першого
`connect()` клієнт підключається знову через 1 с, потім 2 с, 4 с… до 30 с, поки
сервер його не прийме.

Після цього відлік затримок починається спочатку. Сам він ніколи не здається.

- **`disconnect()` — єдиний спосіб його зупинити.**

  Викликайте його під час виходу, розмонтування або коли застосунок більше не
  намагається після невдалого `connect()`, інакше клієнт і далі повторюватиме
  спроби у фоні.

- **`reconnect()`** підключається знову одразу, скасовуючи заплановану спробу.

  Використовуйте для кнопки «Перепідключитися зараз» або коли знаєте, що мережа
  відновилася.

- `connect()`, поки сокет відкритий або підключається, замінює його.

  Попередній `connect()` / `reconnect()`, який ще чекає на сервер, відхиляється
  з `socket connect superseded`.

- `reconnect: false` вимикає автоматичні спроби; `reconnect()` і далі працює, а
  невдалий виклик просто відхиляється.

```ts
retryButton.onclick = () => {
	void socket.reconnect();
};
```

## Надолуження після перепідключення

Поки сокет не працював, вам нічого не надходило. `onReconnected` спрацьовує
щоразу, коли сервер знову приймає сокет:

- після обриву;
- після невдалого першого `connect()`, коли прийнято повторну спробу;
- після кожного прийнятого `reconnect()`.

Для прийнятого `connect()` він не спрацьовує ніколи.

Коли він спрацював, завантажте дані повторно:

```ts
socket.onReconnected(({ attempt }) => {
	// `attempt`: how many tries the outage took
	threadsList.refresh();
	for (const chat of openChats) {
		chat.loadNewestMessages();
	}
});
```

- Він спрацьовує один раз на збій, навіть якщо сервер повторює `connectedEvent`.

- Якщо підписник кидає помилку, вона логується (`console.error`), а решта
  підписників усе одно виконується.

- Відновлюйте з'єднання вручну через `reconnect()`, а не `connect()`, щоб ця
  подія спрацювала.

Замість повторного завантаження всього запитайте, що змінилося від останнього
курсора, який ви бачили (з `Connected`, `Resync` або `updatesCursor` будь-якої
події):

```ts
socket.onReconnected(async () => {
	const { cursor, resync, threads } = await updatesService.fetchUpdates(savedCursor);
	if (resync) {
		threadsList.refresh();
	}
	applyChanges(threads);
	savedCursor = cursor;
});
```

Див. [оновлення](updates.md).

## Токени доступу

Передавайте токен гетером, щоб перепідключення після оновлення токена
використовувало поточний:

```ts
createSocketConfig({
	baseUrl,
	accessToken: async () => (await auth.refreshIfExpired()).token,
});
```

Гетер виконується за кожної спроби підключення, і його час входить у
`connectTimeout`.

Якщо він кидає помилку або відхиляється, спроба невдала з цією помилкою і буде
повторена.

Токен від власного провайдера ідентифікації застосунку (JWT клієнта, наприклад
після того, як гостя пов'язано з цим клієнтом) приймається лише разом із client
id застосунку: передайте його як `clientId` тут і в `createServiceConfig` (див.
[налаштування](setup.md#конфіги)).

Токен гостя теж його приймає, тож застосунок, який починає з гостя, може задати
його від самого початку.

## Браузер офлайн / онлайн

TCP часто помічає мертву мережу лише з великою затримкою, тож після втрати Wi-Fi
стан може ще деякий час бути `connected`. Із `followBrowserNetwork: true`:

- подія браузера `offline` одразу розриває сокет (незавершений `connect()` /
  `reconnect()` відхиляється з `browser went offline`), і планується повторна
  спроба;

- `online` одразу виконує цю спробу, а відлік затримок починається спочатку.

Обробники додаються під час `connect()` / `reconnect()` і знімаються під час
`disconnect()`.

Там, де немає браузерного `window` (Node, SSR, воркери, React Native), опція ні
на що не впливає.

## Повернення на вкладку

Браузери сповільнюють таймери у прихованій вкладці, і коли користувач
повертається, повторна спроба може ще чекати своєї затримки (до `maxDelay`,
типово 30 с).

Із `followPageVisibility` (типово увімкнено) подія `visibilitychange`, коли
вкладка стає видимою, одразу виконує заплановану спробу, а відлік затримок
починається спочатку.

- **Підключений** сокет не чіпається: перевірити його пінгом неможливо, а
  перепідключення справного сокета коштувало б лише зайвого надолуження.

- Поки сторінку приховано, нічого не відбувається; спроба лишається за
  розкладом.

- Обробники додаються під час `connect()` / `reconnect()` і знімаються під час
  `disconnect()`.

  Без браузерного `document` опція ні на що не впливає.
  `followPageVisibility: false` вимикає її.

## Підтвердження доставки

Сервер позначає повідомлення **доставленим** учасникові, лише коли один із
сокетів цього учасника підтвердить його.

До того відправник не бачить статусу `delivered`, а після тайм-ауту сервер
надсилає учасникові push-сповіщення про це повідомлення.

- **Живі повідомлення підтверджуються за вас.**

  Після виконання ваших підписників `ThreadMessage` клієнт надсилає
  підтвердження фрейму.

  Передайте `ackDelivery: false` для клієнта, який не повинен підтверджувати
  доставку, наприклад для супервізора, що спостерігає за чужими чатами.

- **Завантажені повідомлення** (історія, `fetchUpdates` після перепідключення)
  через сокет не проходили.

  Підтвердьте їх через `socket.ack({ threadId, seq })`: усе в треді до цього
  `seq` вважається доставленим (`{ eventId }` підтверджує один живий фрейм за id
  його конверта).

  [Таймлайн треду](timeline.md) робить це для свого треду після кожного
  завантаження та надолуження.

- **`ackDelivery: false` вимикає лише живі підтвердження.**

  Виклики `ack()`, зокрема від таймлайна, і далі підтверджують.

  Спостерігач, який використовує таймлайн, передає йому сокет, у якого `ack`
  нічого не робить:
  `{ onMessage: socket.onMessage.bind(socket), onReconnected: socket.onReconnected.bind(socket), ack: () => false }`.

- `ack()` повертає `false` і нічого не надсилає, поки сокет не підключено і не
  прийнято сервером. Спробуйте знову після наступного `Connected`.

Доставка — це не прочитання: позначайте повідомлення прочитаними через
`markRead()` ([повідомлення](messages.md)).

```ts
const page = await thread.fetchMessageHistory({ size: 50 });
const newest = Math.max(...page.items.map(({ seq }) => Number(seq)));
socket.ack({ threadId: thread.id, seq: newest });
```

## Відписка

`onMessage`, `onState`, `onReconnected` і `onConnectionChange` повертають
функцію, яка вилучає цього підписника.

Викличте її, коли частина застосунку, що підписалася, зникає; повторний виклик
нічого не робить.

```ts
const stop = socket.onMessage(ChatsSocketMessage.Typing, showTyping);
// later
stop();
```

## Помилки

`connect()` і `reconnect()` відхиляються з `Error`:

| Повідомлення | Причина |
| --- | --- |
| `failed to connect to socket` | Сокет повідомив про помилку (сервер недоступний, мережа, TLS…). |
| `socket disconnected` | Сокет закрився до того, як сервер його прийняв, або ви викликали `disconnect()`. |
| `socket connect timed out` | Не було `connectedEvent` протягом `connectTimeout`. |
| `socket connect superseded` | Цю спробу замінив інший `connect()` / `reconnect()`. |
| `browser went offline` | `followBrowserNetwork` помітив, що браузер офлайн. |
| _(помилка вашого гетера)_ | Гетер `accessToken` кинув помилку або відхилився. |
| `Invalid URL` (`TypeError`) | `socketConfig.baseUrl` не є URL або є шляхом, для якого немає сторінки, щоб його розв'язати. Не повторюється. |

Коли перепідключення увімкнено, відхилений виклик — ще не кінець: клієнт
повторює спроби далі.

Помилки сервера надходять як повідомлення `ChatsSocketMessage.Error`, так само
як фрейми, які SDK не зміг розібрати або не знає; винятки в підписниках
логуються, а не надходять туди.

Підписник, що кидає помилку, ніколи не заважає виконанню решти: на тих самих
подіях працюють і власні стори SDK (таймлайн, прев'ю, набір тексту).

## Поширені запитання

**React StrictMode / подвійні ефекти викликають `connect()` двічі.**

Другий виклик замінює перший сокет; перший проміс відхиляється з
`socket connect superseded`.

Перехопіть цю помилку або підключайтеся поза ефектом.

**Чи працює це в Node або SSR?**

Так: використовується глобальний `WebSocket` (він є в Node 22+).
`followBrowserNetwork` там нічого не робить.

**Як дізнатися, що повторна спроба запланована?**

`getConnection().reconnecting` дорівнює `true`, а `nextRetryAt` каже, коли вона
виконається. Див. [з'єднання в одному об'єкті](#зєднання-в-одному-обєкті).

**Чому `onReconnected` не спрацьовує після мого `connect()`?**

Прийнятий `connect()` означає «почати з чистого аркуша». Щоб вручну відновити
розірваний сокет, використовуйте `reconnect()`.
