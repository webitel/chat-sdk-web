[English](../setup.md) | Українська

# Налаштування та домовленості

Те, на що спираються всі інші посібники: два конфіги, як пов'язані сутності та
сервіси, який вигляд мають дані і як проявляються помилки.

**Для якого підходу:** [усіх трьох](approaches.md). Ще не обрали?
[Почніть звідси](overview.md#як-обрати-підхід).

- [Конфіги](#конфіги)
- [Сутності та сервіси](#сутності-та-сервіси)
- [Форма даних](#форма-даних)
- [Пагінація](#пагінація)
- [Помилки](#помилки)
- [Акаунт і контакти](#акаунт-і-контакти)
- [Дані з чату](#дані-з-чату)

## Конфіги

SDK спілкується з IM-шлюзом двома транспортами, у кожного свій конфіг.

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

`accessToken` — це рядок, гетер або асинхронний гетер.

Краще гетер: він читається під час кожного запиту і кожного (пере)підключення
сокета, тож оновлений токен підхоплюється без перестворення чогось.

Рядок лишається незмінним протягом усього життя конфігу.

REST-запити несуть токен у заголовку `X-Webitel-Access`; сокет надсилає його в
першому фреймі після відкриття.

`serviceConfig` має власний екземпляр axios, `serviceConfig.axiosInstance`;
додавайте до нього інтерсептори для наскрізних завдань, як-от логування чи
обробка `401`:

```ts
serviceConfig.axiosInstance.interceptors.response.use(undefined, (error) => {
	if (error.response?.status === 401) auth.logout();
	return Promise.reject(error);
});
```

Створіть кожен конфіг один раз і використовуйте спільно: сутності зберігають
конфіг, з яким їх створено, тому їхні методи звертаються до того самого
екземпляра.

## Сутності та сервіси

Кожна частина REST має **сервіс**, створений із конфігу, методи якого приймають
id:

```ts
import { createMessagesService, createThreadsService } from '@webitel/chat-web-sdk';

const threadsService = createThreadsService(serviceConfig);
const messagesService = createMessagesService(serviceConfig);
```

Те, що повертає сервіс, загорнуто в **сутності**: звичайні дані відповіді плюс
методи, які діють на цей об'єкт, тож його id не треба передавати.

| Сутність | Звідки | З чим працює |
| --- | --- | --- |
| `IThread` | `fetchThreads`, `fetchThread`, `createThread`, `fetchUpdates` (`threads[].dialog`) | тред: надсилання, історія, учасники, теги, прочитання… |
| `ISocketThread` | подія сокета `ThreadCreated` | ті самі дії; поля такі, як їх надсилає сокет (`members` як піри, `createdAt` в Unix ms) |
| `IThreadMember` | `thread.members`, `upgradePreviewToFullMember` | один учасник: вилучення, дозволи |
| `IMessage` | `thread.fetchMessageHistory()`, `searchMessages`, `fetchUpdates` | одне повідомлення: редагування, видалення, реакція, прочитання, пересилання… |
| `ISocketMessage` | подія сокета `ThreadMessage` | ті самі дії, що й в `IMessage` |
| `IContact` | `createContactsService(…).fetchContacts()` | надсилання контакту без треду |
| `ILeftThread` | `searchLeft`, `findLeftThread` | тред, який поточний користувач залишив: лише читання |

Методи сутностей надсилають запит і повертають відповідь. Вони **не змінюють
сутність**, на якій їх викликали: після `message.edit('fixed')` у `message.body`
досі старий текст.

Підтримуйте власний стан актуальним із відповідей і подій сокета або доручіть це
[таймлайну треду](timeline.md).

`IThread` та `IContact` обидва є **пірами** для повідомлень: вони мають спільні
`sendMessage`, `sendContact`, `sendLocation` і `sendInteractive`
(`IMessageSender`), тож код, який надсилає, може приймати будь-який із них. Див.
[повідомлення](messages.md#надсилання).

## Форма даних

- **Ключі в camelCase.** Шлюз використовує snake_case; SDK перетворює ключі в
  обидва боки, і лише ключі: значення лишаються такими, як надіслано, для
  кожного ендпоінта і для сокета.

  Назви тегів, id та інші рядкові елементи масивів не змінюються (`vip_customer`
  лишається `vip_customer`); `metadata` і `variables` — дані користувача, тож
  їхні ключі теж зберігаються.

  Єдиний виняток — `fields`, де перелічено поля відповіді: пишіть їх у
  camelCase, SDK перетворить.

- **Поля REST типу int64 — рядки**: `seq`, `createdAt`, `updatedAt`,
  `durationMs` та інші часові мітки. Кількості, як-от `unreadCount`, — числа.

  Для арифметики перетворюйте через `Number(...)`; часові мітки Unix ms безпечно
  вміщуються в число JS.

- **Дані сокета використовують числа** для тих самих полів і рядкові `type`
  повідомлень (`text`, `image`, …) там, де в історії REST числові коди. Саме так
  їх надсилає кожен із серверів (ADR 2).

  `toChatMessage` зводить обидва варіанти до однієї форми `ChatMessage` із
  числами; її використовує [таймлайн](timeline.md).

- Типи відповідей належать самому шлюзу (моделі `@webitel/api-services`), тож
  більшість полів необов'язкові: порожні значення шлюз пропускає.

## Пагінація

Списки використовують один із двох стилів:

| Стиль | Де | Запит | Відповідь |
| --- | --- | --- | --- |
| **Сторінка** | `fetchThreads`, `fetchContacts`, `searchLeft`, `searchTags` | `{ page, size }`, `page` від 1 | `next: true`, поки є наступна сторінка |
| **Курсор** | `fetchMessageHistory`, `searchMessages` | `{ cursorId?, cursorBefore?, cursorAround?, size? }`; перша сторінка без курсора | `nextCursor.id` / `prevCursor.id` |

Курсор — це id повідомлення, від якого гортати, тому нові повідомлення між
викликами не зсувають сторінку. Див. [повідомлення](messages.md#історія).

## Помилки

- **REST-виклики** відхиляються з помилкою axios (`AxiosError`): статус шлюзу в
  `error.response.status`, його повідомлення в `error.response.data`.

  Кілька методів також відхиляються зі звичайною `Error`:

  - ще до надсилання, коли бракує обов'язкового аргументу (наприклад,
    завантаження файлів без файлів або `message.markRead()` на повідомленні без
    `threadId`);

  - після надсилання, коли у відповіді немає сутності, яку мало бути створено
    (`createThread`, `upgradePreviewToFullMember`).

- **Пакетні виклики за принципом «наскільки вийде»** успішні, навіть коли
  частину елементів не оброблено: `deleteMessages` і `forwardMessages`
  повертають `skipped` із причиною для кожного елемента. Перевіряйте його.

- Збої **сокета** мають власні помилки та подію `Error`: див.
  [сокет](socket.md#помилки).

## Акаунт і контакти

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

Методи надсилання контакту адресують повідомлення контакту (`sub` / `iss`), а не
id треду.

### Токен гостя

Застосунок для кінцевих користувачів (віджет чату на сайті) отримує власний
токен від шлюзу: `issueToken` надсилає `POST /v1/auth/token` із `clientId`
застосунку та `identity` кінцевого користувача.

Звідки береться identity (вхід на порталі, капча), вирішує застосунок.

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

`issueToken` іде без токена з конфігу: його гетер не викликається (можливо, він
чекає саме на цей токен), і `X-Webitel-Access` не надсилається.

Тож той самий `serviceConfig` може читати токен, який повернув `issueToken`:
`accessToken: () => auth?.token?.accessToken`.

`identity.metadata` надсилається без змін.

## Дані з чату

Більшість того, що повертає SDK, написав у чаті хтось інший: тексти повідомлень,
імена контактів і учасників, назви файлів, підписи кнопок, змінні та URL
вкладень. Ставтеся до цього як до вхідних даних вашого застосунку.

- **Показуйте це як текст.** Виводьте ці значення через текстові прив'язки
  (`{{ }}` у Vue, `{value}` у JSX) або `textContent`.

  Не передавайте їх у `v-html`, `innerHTML` чи рендерер Markdown, який лишає
  сирий HTML.

- **Перевіряйте URL, перш ніж робити з них посилання.** `url` документа або
  `link` зображення — це значення від відправника.

  Перш ніж підставляти його в `href` або `src`, дозвольте очікувані схеми й
  відкиньте решту:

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
- **Беріть id із SDK, а не лише з адресного рядка.** Коли id треду або
  повідомлення надходить із маршруту, глибокого посилання чи форми, звірте його з
  даними, які повернув SDK (список тредів, завантажений тред), перш ніж викликати
  з ним методи.

- **Не допускайте токен у логи.** Сутності (`IThread`, `IMessage`, `IContact`,
  `IThreadMember`) не показують свій конфіг у `JSON.stringify` та `Object.keys`,
  а `error.config.headers` невдалого REST-виклику більше не містить
  `X-Webitel-Access`.

  Самі конфіги токен містять: не логуйте й не серіалізуйте `serviceConfig` чи
  `socketConfig`.

- **Використовуйте `https://` та `wss://`.** Токен іде з кожним запитом і кожним
  підключенням сокета.

  Конфіги виводять попередження в консоль, коли `baseUrl` починається з `http://`
  або `ws://` на хості, відмінному від `localhost` / `127.0.0.1`.

- **Краще передавати токен гетером** (див. [конфіги](#конфіги)): тоді
  короткочасний токен оновлюється, а не лишається незмінним на все життя конфігу.
