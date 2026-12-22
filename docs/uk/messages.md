<!-- source: docs/messages.md sha256:d7eef88f06c0 -->
[English](../messages.md) | Українська

# Повідомлення

Методи тут надсилають запит і повертають відповідь; вони не змінюють
повідомлення, на якому їх викликали. Якщо потрібні повідомлення, що завжди
актуальні, див. [таймлайн треду](timeline.md).

Повідомлення надходять з історії (`thread.fetchMessageHistory()`, `IMessage`)
і з сокета (`ChatsSocketMessage.ThreadMessage`, `ISocketMessage`). Обидва
мають описані нижче дії; методи сервісу натомість приймають id.

```ts
import { createMessagesService } from '@webitel/chat-web-sdk';

const messagesService = createMessagesService(serviceConfig);
```

- [Надсилання](#надсилання)
- [Історія](#історія)
- [Редагування, видалення, реакції, прочитання](#редагування-видалення-реакції-прочитання)
- [Набір тексту та прочитання треду](#набір-тексту-та-прочитання-треду)
- [Інтерактивні кнопки](#інтерактивні-кнопки)
- [Картки контактів, локації, інтерактивні повідомлення, нотатки, пересилання](#картки-контактів-локації-інтерактивні-повідомлення-нотатки-пересилання)
- [Пошук та історія редагувань](#пошук-та-історія-редагувань)
- [Відповіді, повторні спроби, уже завантажені файли](#відповіді-повторні-спроби-уже-завантажені-файли)

## Надсилання

`sendMessage(params, { sendId?, onProgress?, onUploaded?, signal? })` є на кожному пірі
(`IThread`, `IContact`).
Повідомлення має необов'язковий текст `body` і щонайбільше один вид
`attachments`:

```ts
import { MessageAttachmentType } from '@webitel/chat-web-sdk';

await thread.sendMessage({
	body: 'Hello',
});

await thread.sendMessage({
	body: 'The contract', // caption, optional
	attachments: {
		type: MessageAttachmentType.Documents, // or MessageAttachmentType.Images
		files: [
			...(input.files ?? []),
		], // a File or File[]
	},
});
```

- Файли спершу завантажуються, потім надсилаються одним повідомленням.
  Зображення теж ідуть як повідомлення-документ: ендпоінта для зображень
  шлюз не має ([ADR 5](../adr/0005-images-sent-as-documents.md)).
  Порожній `files` відхиляється ще до будь-якого надсилання.
- **Куди йдуть файли**: якщо в конфізі сервісу задано `mediaUrl`
  ([налаштування](setup.md#конфіги)), то до медіаендпоінта IM-шлюзу, один
  файл за одним (`POST {mediaUrl}` відкриває завантаження,
  `PUT {mediaUrl}?uploadId=…` надсилає байти). Він приймає токен гостя, тож
  застосунку для кінцевих користувачів він необхідний. Якщо один файл не
  завантажився, попередні лишаються завантаженими, але невикористаними, і
  повторне надсилання завантажить їх знову. Без `mediaUrl` файли йдуть до
  `{baseUrl}/storage/file/{key}/upload`, де `{key}` — id треду або `sub:iss`
  для контакту, з яким треду ще немає; там приймається лише токен користувача
  Webitel.
- **`onProgress`** отримує `{ loaded, total }` у байтах, сумарно за всіма
  файлами надсилання. **`signal`** (`AbortSignal`) перериває завантаження, а
  також надсилання, якщо воно ще не пішло; проміс відхиляється. Надсилання,
  яке вже виконується, не скасовується: сервер міг його отримати, тож
  результат був би невідомий. **`onUploaded`** отримує id файлів у сховищі
  (`{ id, fileName, mimeType, sizeBytes }[]`, у переданому порядку), щойно їх
  завантажено і до надсилання повідомлення: саме з ними файли можна надіслати
  знову за посиланням (нижче). Для файлів, надісланих за посиланням, не
  викликається.
  Надсилання без файлів ігнорує всі три. [Таймлайн](timeline.md) приймає їх як
  `timeline.send(params, { onProgress, signal })`; перерване надсилання з
  нього вилучається. Переривання він розпізнає за помилкою, тобто `reason`
  сигналу або `CanceledError` з axios, тож ваш інтерсептор axios має
  передавати скасування далі як одну з них. Завантаження на `mediaUrl`,
  перерване під час передавання байтів, закривається на сервері через
  `DELETE {mediaUrl}?uploadId=…`.

```ts
const controller = new AbortController();
await thread.sendMessage(
	{
		attachments: {
			type: MessageAttachmentType.Documents,
			files,
		},
	},
	{
		onProgress: ({ loaded, total }) => (percent.value = (loaded / total) * 100),
		signal: controller.signal, // controller.abort() on "cancel"
	},
);
```

- **`sendId`** — ваш власний id надсилання. Відлуння `ThreadMessage` від
  сервера повертає його, тож ви можете замінити оптимістичну бульбашку
  «надсилається…» справжнім повідомленням. [Таймлайн](timeline.md) робить це
  за вас.
- Відповідь містить `id` нового повідомлення. Саме повідомлення надходить із
  сокета як `ThreadMessage`, відправникові теж.
- Інші види (картки контактів, локації, інтерактивні, внутрішні нотатки) мають
  власні методи: див. [нижче](#картки-контактів-локації-інтерактивні-повідомлення-нотатки-пересилання).
- Без сутності `messagesService.sendTextMessage({ to, body })`,
  `sendDocumentMessage({ to, … })` і `sendImageMessage(…)` приймають
  одержувача як `to`: `{ threadId }` або `{ contact: { sub, iss } }`. Типи
  їхніх параметрів: `MessageSendTextParams`, `MessageSendDocumentParams` і
  `MessageSendImageParams`.

## Історія

`thread.fetchMessageHistory(params?)` (або
`messagesService.fetchMessageHistory(threadId, params?)`) повертає сторінку
`IMessage` із курсорами для гортання далі.

```ts
// the newest page
const page = await thread.fetchMessageHistory({
	size: 50,
});

// the page before it: older than the oldest message shown
const older = await thread.fetchMessageHistory({
	size: 50,
	cursorId: oldestShown.id,
	cursorBefore: false,
});
```

| Параметр                    |                                                                                               |
| --------------------------- | --------------------------------------------------------------------------------------------- |
| `size`                      | кількість повідомлень на сторінці                                                             |
| `cursorId`                  | повідомлення, від якого гортати; без нього — найновіша сторінка                               |
| `cursorBefore`              | `false`: повідомлення, старіші за курсор; `true`: новіші                                      |
| `cursorAround`              | `size` повідомлень навколо курсора, `cursorBefore` ігнорується: відкрити знайдене в контексті |
| `ids`, `senderIds`, `types` | фільтри                                                                                       |

Відповідь має `items` (для показу впорядкуйте їх за `seq`); `nextCursor` /
`prevCursor`, щоб продовжити від найстарішого / найновішого повідомлення
сторінки; і `updatesCursor` — курсор, від якого
[надолужувати пропущене](updates.md). `nextCursor` / `prevCursor` мають вигляд
`{ id }`: передайте `.id` як наступний `cursorId`.

Тред, який поточний користувач залишив (`ILeftThread`), теж має
`fetchMessageHistory` (`messagesService.fetchLeftThreadMessageHistory`,
`GET /v1/threads/{id}/left_threads/messages`): повідомлення за періоди, коли
користувач був учасником, з тими самими параметрами, крім `cursorAround`.

Щоб показати історію без [таймлайна](timeline.md) (закритий чат), перетворіть
кожен елемент на `ChatMessage` через `toChatMessage`, а позиції прочитання
треду — на `readStates` таймлайна через `toReadStates(thread)`:

```ts
import {
	getMessageDelivery,
	toChatMessage,
	toReadStates,
} from '@webitel/chat-web-sdk';

const messages = page.items.map((item) =>
	toChatMessage(item, {
		threadId: thread.id,
	}),
);
const readStates = toReadStates(thread);
getMessageDelivery(
	{
		readStates,
		selfMemberId,
	},
	messages[0],
);
```

## Редагування, видалення, реакції, прочитання

| Метод повідомлення                  | Метод сервісу                           | Ендпоінт                           | Інші отримують           |
| ----------------------------------- | --------------------------------------- | ---------------------------------- | ------------------------ |
| `message.edit(body)`                | `editMessage(id, { body })`             | `PATCH /v1/messages/{id}`          | `MessageEdited`          |
| `message.delete()`                  | `deleteMessages(ids)`                   | `POST /v1/messages/delete`         | `MessageDeleted`         |
| `message.react(emoji, { sendId? })` | `setReaction(id, { emoji, sendId? })`   | `POST /v1/messages/{id}/reaction`  | `MessageReaction`        |
| `message.markRead()`                | `markRead(threadId, { id?, upToSeq? })` | `POST /v1/threads/{threadId}/read` | `MessageStatus` (`read`) |

- **Редагування** замінює `body`, який не може бути порожнім. Редагувати може
  лише відправник або вповноважений користувач. Відповідь містить нові
  `version` та `editedAt`.
- **Видалення** працює для власних повідомлень поточного користувача в
  активному чаті. Воно діє за принципом «наскільки вийде»: `deleteMessages`
  повертає `deletedIds` і `skipped` (кожен із `reason`) і не провалює весь
  виклик через одне повідомлення.
- **Реакція** задає єдину реакцію користувача на повідомлення. `''` прибирає
  її; інший емодзі замінює; той самий емодзі вдруге нічого не змінює. `action`
  у відповіді каже, що саме сталося (`SET`, `REMOVED`, `UNCHANGED`). `sendId`
  повертається в події `MessageReaction`, щоб оптимістичний UI міг їх зіставити.
- **Прочитання** позначає тред прочитаним до цього повідомлення включно. Якщо
  задано і `upToSeq`, і `id`, діє `upToSeq`. Позиція прочитання рухається лише
  вперед, тож прочитання старішого повідомлення нічого не змінює.
  `message.markRead()` бере `threadId` повідомлення і відхиляється, якщо його
  немає (скажімо, повідомлення створено вручну).

```ts
socket.onMessage(ChatsSocketMessage.ThreadMessage, (data) => {
	const message = data as ISocketMessage;
	void message.markRead();
});

const { skipped } = await messagesService.deleteMessages([
	'm-1',
	'm-2',
]);
```

Ключі запитів і відповідей перетворюються між camelCase та snake_case,
значення — ні: id та емодзі надходять і надсилаються як є.

## Набір тексту та прочитання треду

| Метод треду                                       | Метод сервісу                   | Ендпоінт                       | Інші отримують           |
| ------------------------------------------------- | ------------------------------- | ------------------------------ | ------------------------ |
| `thread.sendTyping({ previewText?, timeoutMs? })` | `sendTyping(threadId, params?)` | `POST /v1/threads/{id}/typing` | `Typing`                 |
| `thread.markRead({ id } \| { upToSeq })`          | `markRead(threadId, params)`    | `POST /v1/threads/{id}/read`   | `MessageStatus` (`read`) |

- **Набір тексту** існує лише в реальному часі: не зберігається і не
  надсилається push-сповіщенням. Індикатор тримається `timeoutMs` (на сервері
  типово близько 6 с, щонайбільше 30 с), тож викликайте метод знову, поки
  користувач набирає, але не на кожне натискання. `previewText` — жива чернетка
  (щонайбільше 1024 байти), яку видно лише там, де увімкнено цю функцію; `''`
  прибирає показану чернетку.
- **Прочитання**: до `upToSeq`, коли ви знаєте останній seq на екрані, або до
  повідомлення `id`. Старіший ендпоінт шлюзу `POST /v1/messages/{id}/read`
  робить те саме, і SDK його не обгортає.

## Інтерактивні кнопки

`message.sendInteractiveCallback({ buttonCode, callbackData? })` повідомляє, що
користувач натиснув кнопку інтерактивного повідомлення
(`POST /v1/messages/interactive/{id}/callback`). Відповідь повторює кнопку,
`reactedAt` і `reactedBy`; інші учасники отримують `InteractiveCallback`.

```ts
await message.sendInteractiveCallback({
	buttonCode: 'confirm',
	callbackData: 'order-42',
});
```

## Картки контактів, локації, інтерактивні повідомлення, нотатки, пересилання

`sendMessage` охоплює текст і файли. Інші види мають власні методи на кожному
пірі (`IThread`, `IContact`) з тими самими опціями `{ sendId? }`; одержувач —
сам пір.

| Метод піра                                                    | Метод сервісу                         | Ендпоінт                        |
| ------------------------------------------------------------- | ------------------------------------- | ------------------------------- |
| `peer.sendContact({ name?, phoneNumber?, email? })`           | `sendContactMessage({ to, … })`       | `POST /v1/messages/contact`     |
| `peer.sendLocation({ latitude, longitude, name?, address? })` | `sendLocationMessage({ to, … })`      | `POST /v1/messages/location`    |
| `peer.sendInteractive({ body?, interactive })`                | `sendInteractiveMessage({ to, … })`   | `POST /v1/messages/interactive` |
| `thread.sendInternalNote({ body, replyToMessageId? })`        | `sendInternalNote({ to, … })`         | `POST /v1/messages/internal`    |
| `message.forward(to, { sendId?, sendAs? })`                   | `forwardMessages({ messageIds, to })` | `POST /v1/messages/forward`     |

- **Внутрішню нотатку** бачать лише користувачі Webitel: її ніколи не
  доставляють ні клієнтові, ні в зовнішній месенджер.
- **Пересилання** копіює повідомлення в прямий чат із `to`, зберігаючи в
  кожному позначку про його початкового автора; вихідний чат не змінюється.
  Воно діє за принципом «наскільки вийде»: у відповіді є нові `ids`, цільовий
  `threadId` і пропущені вихідні повідомлення в `skipped`.
- `metadata` під час надсилання — ваші власні дані «ключ/значення», які
  надсилаються без змін: їхні ключі не перетворюються на snake_case.

## Пошук та історія редагувань

| Метод                      | Метод сервісу                                                                           | Ендпоінт                          |
| -------------------------- | --------------------------------------------------------------------------------------- | --------------------------------- |
| —                          | `searchMessages({ q, threadId?, senderIds?, types?, cursorId?, cursorBefore?, size? })` | `GET /v1/messages/search`         |
| `message.fetchRevisions()` | `fetchMessageRevisions(messageId)`                                                      | `GET /v1/messages/{id}/revisions` |

- **Пошук** шукає `q` без урахування регістру в будь-якому місці тексту
  повідомлення: в одному треді, якщо задано `threadId`, інакше в усіх тредах
  користувача. Результати — `IMessage` зі своїм `threadId`, тож можна відкрити
  цей тред і перейти до знайденого, передавши його id як курсор історії.
  Гортайте за `nextCursor` / `prevCursor` із відповіді. SDK надсилає
  `cursorId` / `cursorBefore` / `cursorAround` як `cursor.id` /
  `cursor.before` / `cursor.around` шлюзу; `cursorAround` шлюз застосовує лише
  до історії, тож відкривайте знайдене в контексті саме там.
- **Ревізії** — це редагування та видалення повідомлення, від найстаріших:
  `version` 1 — оригінал, `action` — `MessageRevisionAction`
  (`MessageRevisionActionCreated` / `…Edited` / `…Deleted`; значення
  `MESSAGE_REVISION_ACTION_CREATED`, …), а `body` — текст після цієї зміни.
  Для видалення `body` — це текст, який повідомлення ще мало. Читати їх може
  будь-який учасник треду; якщо повідомлення ніколи не змінювалося, їх немає.

## Відповіді, повторні спроби, уже завантажені файли

Окрім `body` та `attachments`, `sendMessage` приймає:

- **`replyToMessageId`**: повідомлення, на яке відповідають. Сервер зберігає у
  відповіді його знімок (`replyTo`: текст, тип, відправник).
- **`retryOf`**: повідомлення поточного користувача, яке сервер не зміг
  доставити (`MessageStatus` `failed` або `failures` в історії). Сервер
  видаляє його й оголошує видаленим, вказавши нове повідомлення в
  `replacedBy`. Кожна невдача має `error: { code, message }`;
  `toChatMessage` і таймлайн перетворюють її на `failure` повідомлення
  ([таймлайн](timeline.md#знімок-стану)).

`sendContact` і `sendLocation` теж приймають обидва.

Файли, які вже є у сховищі, можна надіслати за посиланням, не завантажуючи їх
знову, за їхніми id у сховищі: з повідомлення, яке зберіг сервер
(`documents[].id` / `images[].id` у `ChatMessage`), наприклад із невдалого
повідомлення, яке ви повторюєте, або з `onUploaded` надсилання:

```ts
await thread.sendMessage({
	attachments: {
		type: MessageAttachmentType.Documents,
		uploaded: [
			{
				id: '42',
				fileName: 'contract.pdf',
				mimeType: 'application/pdf',
			},
		],
	},
	retryOf: failed.id,
});
```

`retry(id)` [таймлайна треду](timeline.md) робить це за вас. Він зберігає на
повідомленні id файлів, які завантажило надсилання, тож надсилання, яке сервер
підтвердив, але копія якого так і не надійшла, повторюється з тими самими
файлами.
