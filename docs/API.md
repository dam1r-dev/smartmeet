# SmartMeet API (контракт MVP)

Базовый URL по умолчанию: `http://localhost:8000`. Все тела запросов и ответов в JSON. CORS разрешён для `http://localhost:3000`.

## Авторизация

При вступлении в событие участник получает `token`. Дальше он передаёт его в заголовке:

```
X-Participant-Token: <token>
```

Нет токена или токен неверный → `401 {"detail": "invalid token"}`.

## Справочники

`goal` — одна из целей участника на этом событии:

| Значение | Смысл |
|---|---|
| `team` | ищу команду или людей в команду |
| `job` | ищу работу или стажировку |
| `hire` | нанимаю |
| `cofounder` | ищу кофаундера |
| `investor_seek` | ищу инвестора |
| `investor` | инвестирую в стартапы |
| `mentor` | хочу быть ментором |
| `mentee` | ищу ментора |
| `partners` | ищу партнёров или клиентов |
| `networking` | просто знакомлюсь |
| `other` | другое: своя цель в `goal_text` |

`goal_text` (строка до 80 символов, необязательное поле запроса): обязателен и непуст после `strip`, если `goal == "other"` (иначе `422`); при других целях игнорируется и сохраняется как `null`. Отдаётся в `PublicProfile.goal_text` (`/me`, `/recommendations`, `/matches`, карта) и обновляется через `PUT /me`. Скоринг: `investor_seek` ↔ `investor` = 1.0, `investor_seek` с `cofounder`/`partners` = 0.5, `investor` с `hire`/`partners` = 0.4, `other` ведёт себя как `networking`.

## Модели

`PublicProfile` — то, что видят другие до взаимного мэтча (контактов здесь нет):

```json
{
  "id": "uuid",
  "name": "Алия",
  "role": "Data Scientist",
  "offer": "ML-модели и работа с данными",
  "seek": "Фронтенд-разработчика в команду",
  "interests": ["ML", "EdTech"],
  "goal": "team",
  "goal_text": null
}
```

`Contacts` — только для себя и для взаимных мэтчей:

```json
{ "telegram": "@aliya", "linkedin": "https://...", "github": "aliya", "email": "a@example.com" }
```

Все поля `Contacts` необязательны, но при создании профиля хотя бы одно должно быть заполнено.

## Эндпоинты

### `POST /events`
Создать событие (страница организатора).
Запрос: `{"name": "KazIT Meetup #5", "slug": "kazit-5"}` (`slug` необязателен, иначе генерируется из имени).
Ответ `201`: `{"id": "uuid", "slug": "kazit-5", "name": "KazIT Meetup #5", "participants_count": 0}`.
`slug` занят → `409`.

### `GET /events/{slug}`
Ответ `200`: тот же объект события с актуальным `participants_count`. Нет события → `404`.

### `POST /events/{slug}/participants`
Вступить в событие и создать профиль.
Запрос:
```json
{
  "name": "Дамир",
  "role": "Frontend-разработчик",
  "offer": "React, Next.js, дизайн интерфейсов",
  "seek": "ML-инженера в команду на хакатон",
  "interests": ["AI", "EdTech"],
  "goal": "team",
  "contacts": { "telegram": "@damir" }
}
```
Ограничения: `name` 1–60 символов, `role` до 80, `offer` и `seek` 3–500, `interests` до 10 строк по 40 символов.
Ответ `201`: `{"participant": PublicProfile, "contacts": Contacts, "token": "..."}`.
Ошибка валидации → `422`.

### `GET /me`
Ответ `200`: `{"participant": PublicProfile, "contacts": Contacts, "event": Event}`.

### `GET /recommendations?limit=5`
Рекомендации для текущего участника внутри его события. `limit` 1–20, по умолчанию 5. Не включает самого участника, уже лайкнутых, пропущенных и уже сматченных.
Ответ `200`:
```json
[
  {
    "participant": PublicProfile,
    "score": 0.82,
    "reason": "Вы ищете ML-инженера, а Алия ищет фронтенд-разработчика.",
    "icebreaker": "Привет! Ты ещё ищешь фронтенд в команду?"
  }
]
```

### `POST /likes`
Запрос: `{"target_id": "uuid", "action": "like"}` или `"action": "skip"`.
Ответ `200`:
- нет взаимности: `{"matched": false}`;
- взаимно: `{"matched": true, "match": {"participant": PublicProfile, "contacts": Contacts}}`.
Цель из другого события или сам участник → `400`. Нет цели → `404`. Повторный запрос с тем же `target_id` заменяет прежнее действие.

### `GET /matches`
Ответ `200`: `[{"participant": PublicProfile, "contacts": Contacts}]`, новые сверху.

### `GET /health`
Ответ `200`: `{"status": "ok"}`.

## Настройки события и экран организатора

`POST /events` дополнительно возвращает `admin_token`; `EventOut` содержит `config`; `Recommendation` — `breakdown`; анкета участника — `answers`. Новые эндпоинты `GET /events/{slug}/admin`, `PUT /events/{slug}`, `POST /events/{slug}/preview` (заголовок `X-Admin-Token`) описаны в [ORGANIZER.md](ORGANIZER.md).

Карты участников (NFC/QR): `GET /cards/{code}`, `card_code` в `JoinOut`/`MeOut`, материалы и сертификат — см. [CARD.md](CARD.md).

## Страница события (хаб)

NFC-карта события открывает `/e/{slug}/hub`. Данные — публичный эндпоинт без авторизации (rate limit 600 запросов/мин с IP).

### `GET /events/{slug}/hub`
Ответ `200`:

```json
{
  "event": { "id": "uuid", "slug": "demo", "name": "SmartMeet Demo", "participants_count": 30, "config": { "date_text": "14 декабря 2026, 10:00–18:00", "place": "Narxoz University, Алматы", "program": [{ "time": "10:00", "title": "Открытие", "speaker": "Кайрат", "note": null }] } },
  "participants_count": 30,
  "participants": [{ "name": "Алия", "role": "Data Scientist", "interests": ["ML"], "card_code": "ABCD2345" }],
  "materials": [{ "id": "uuid", "kind": "photo", "title": "Фотоальбом", "url": "https://...", "created_at": "..." }]
}
```

- `participants` — до 200 человек, новые сверху; `null`, если организатор выключил `config.modules.public_participants`. Контактов, ответов анкеты и токенов в ответе нет. `card_code` ведёт на публичную карту `/c/{code}`.
- `materials` — пусто, если выключен модуль `materials`.
- Неизвестный `slug` → `404`.

Новые необязательные поля `config` (настраиваются через `PUT /events/{slug}`): `date_text` (до 80 символов), `place` (до 140), `program` (до 40 пунктов `{time ≤20, title 1..140, speaker ≤80, note ≤200}`), `modules.public_participants` (по умолчанию `true`).

### Галерея фото события

Фото хранятся в таблице `event_photos` (байты в БД, не в `config`). Хаб отдаёт `photos: [{id, url, caption, width, height}]` — по `position`, затем `created_at`; `url` относительный (`/events/{slug}/photos/{id}`), клиент добавляет базовый адрес API.

- `GET /events/{slug}/photos` — публичный список (как в хабе). Rate limit 1200/60 с на IP.
- `GET /events/{slug}/photos/{id}` — публично, сырое изображение, `Content-Type` по содержимому, `Cache-Control: public, max-age=86400, immutable`. Чужой/неизвестный id → `404`.
- `POST /events/{slug}/photos` (`X-Admin-Token`, 30 запросов/мин с IP) — тело JSON `{"data_url": "data:image/jpeg;base64,...", "caption": "до 140"}` (multipart не используется: `python-multipart` не в зависимостях). Только jpeg/png/webp, проверка по сигнатуре (заявленный тип обязан совпасть); до 1,5 МБ после декодирования (`413`), не более 12 фото на событие (`409`), неверный тип/сигнатура `415`, битый data URL `422`. Ответ `201`: `PhotoOut`. Размеры `width`/`height` берутся из заголовка файла (могут быть `null`).
- `PATCH /events/{slug}/photos/{id}` (admin) — `{"caption"?: str|null, "position"?: int}`; `position` — новый индекс в списке (0..n-1), остальные сдвигаются.
- `DELETE /events/{slug}/photos/{id}` (admin) → `204`.

### Новые поля `config`

- `event_date` — `YYYY-MM-DD` или `null` (проверяется как календарная дата). Хаб подсвечивает в программе «Сейчас»/«Далее», если сегодня этот день и у пунктов время `HH:MM`.
- `media_url` (https, до 500) и `media_label` (до 60; по умолчанию на странице «Все фото и видео») — кнопка на ссылку Google Drive / Яндекс Диск и т. п. Пустая строка → `null`.
- `winners` — до 3 записей `{place: 1|2|3 (уникально), team 1..80, project ≤140, members ≤200, prize ≤80}`, сохраняются отсортированными по месту. Пустой список — блок «Победители» не показывается.

### Конструктор страницы: `hub_blocks` и `hub_style`

Оба поля необязательны (`null` по умолчанию). Событие без них рендерится как раньше. Задаются через `PUT /events/{slug}` в `config`, возвращаются в `GET /events/{slug}/hub`. Ошибки валидации — `422`.

**`hub_blocks`** — упорядоченный список блоков (до 30). `null` = раскладка по умолчанию (порядок зависит от `phase`); с массивом порядок ровно такой, как задан (пустой массив — пустая страница). Каждый блок: `id` (1..40 символов `[A-Za-z0-9_-]`, уникален), `type`, `hidden` (bool, по умолчанию `false`), `title` (≤80, переопределяет заголовок раздела). Неизвестный `type` сервер отклоняет, а клиент при чтении игнорирует.

- Встроенные (без доп. полей, каждый не более одного раза): `hero`, `cta`, `gallery`, `media_button`, `program`, `winners`, `materials`, `participants`.
- `text`: `body` 1..4000 (простой текст, абзацы через пустую строку, HTML не рендерится), `align` `left|center`.
- `video`: `url` (https, ≤500; YouTube / Vimeo встраиваются, `.mp4`/`.webm` — `<video>`, иначе кнопка-ссылка), `caption` ≤140.
- `image`: `photo_id` (uuid фото события) **или** `url` (https), `caption` ≤140.
- `button`: `label` 1..40, `url` (https, ≤500), `style` `primary|ghost`.
- `countdown`: `target` `YYYY-MM-DDTHH:MM` (локальное время зрителя), `label` ≤60 (по умолчанию «До начала»).
- `faq`: `items` до 20 × `{q 1..140, a 1..1000}`.
- `partners`: `items` до 24 × `{name 1..60, logo_url (https)|null, photo_id|null, url (https)|null}`.

**`hub_style`**: `bg`, `bg2` (если задан — градиент `bg → bg2`), `accent2`, `text` — `#rrggbb` или `null`; `card` `glass|solid|outline` (по умолчанию `glass`); `radius` `sm|md|lg` (`lg`); `font` `default|rounded|serif` (`default`, только системные шрифты). Пустой объект допустим (все значения по умолчанию).

## Telegram-уведомления о мэтчах

`GET /me` дополнительно возвращает `telegram_link` (`https://t.me/<bot>?start=<код>` или `null`, если бот не настроен) и `telegram_connected` (участник уже привязал чат). Код в ссылке — отдельный одноразовый `tg_link_code`, не токен входа.

### `POST /telegram/webhook`
Вебхук Telegram (не для клиентов). Бот выключен (нет `TELEGRAM_BOT_TOKEN`/`TELEGRAM_BOT_USERNAME`) → `404`. Если задан `TELEGRAM_WEBHOOK_SECRET`, заголовок `X-Telegram-Bot-Api-Secret-Token` обязан совпасть, иначе `403`. Обрабатывается только `message.text` с `/start [код]`: с кодом чат привязывается к участнику, без кода бот присылает описание. Ответ всегда `200 {"ok": true}`.

При взаимном мэтче через `POST /likes` уведомление получает только вторая сторона (если привязала Telegram): имя, роль и контакты инициатора. Боты-демо уведомления не получают.

## Правила приватности

- Контакты другого участника API отдаёт только после взаимного `like`.
- В объяснение (`reason`, `icebreaker`) никогда не попадают контакты.
- Текст профиля считается недоверенным вводом.
