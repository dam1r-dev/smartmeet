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
    "percent": 82,
    "factors": [
      {"key": "mutual", "label": "Взаимная польза", "score": 0.9, "weight": 0.44, "detail": "Вам подходит 88% · вы им 92%"},
      {"key": "interest", "label": "Общие интересы", "score": 0.7, "weight": 0.16, "detail": "Общие: AI, EdTech"},
      {"key": "goal", "label": "Цели совпадают", "score": 1.0, "weight": 0.2, "detail": "команда ↔ команда"}
    ],
    "breakdown": {"mutual": 0.9, "interest": 0.7, "goal": 1.0},
    "reason": "Вы ищете ML-инженера, а Алия ищет фронтенд-разработчика.",
    "icebreaker": "Привет! Ты ещё ищешь фронтенд в команду?"
  }
]
```

#### Честный процент совпадения (`percent`, `factors`)
`percent = round(100 * score)`, `score` — взвешенная сумма факторов (каждый 0..1), без случайности и накрутки. Факторы:
`mutual` (взаимная польза: семантика offer(A)→seek(B) и offer(B)→seek(A), геометрическое среднее — односторонний мэтч ниже), `interest` (0.5·Jaccard тегов + 0.5·сходство эмбеддингов интересов), `goal` (таблица совместимости целей, зависит от сценария), `skills` (навыки одного в «ищу»/тегах другого, вес 0.10), `level` (уровни по цели: ментор↔менти — нужен разрыв, команда/кофаундер — близкий уровень; для `job`↔`hire` и инвесторов фактор не считается; вес 0.05), `format` (формат работы и общий язык, вес 0.05), `answers` (одинаковые ответы на select-поля организатора, вес 0.05).
Если у пары нет данных для фактора (поле не заполнено у одного из участников), фактор **исключается**, а веса остальных нормируются (в `factors[].weight` сумма = 1). Старые анкеты без новых полей оцениваются только по `mutual`/`interest`(если есть интересы)/`goal`. Веса большой тройки (`mutual`/`interest`/`goal`) берутся из сценария/весов события и нормируются на 1, малые факторы добавляются сверху.
Калибровка косинуса в 0..1: `clip((cos - floor) / (ceil - floor), 0, 1)`; `hash`: mutual 0.0..0.45, interest 0.0..0.6; `e5`: mutual 0.80..0.90, interest 0.85..0.97 (у e5 несвязанные тексты дают cos ≈ 0.81–0.84). `breakdown` оставлен для совместимости. Порядок выдачи — MMR (разнообразие) по этому же score.

### `POST /likes`
Запрос: `{"target_id": "uuid", "action": "like"}` или `"action": "skip"`.
Ответ `200`:
- нет взаимности: `{"matched": false}`;
- взаимно: `{"matched": true, "match": {"participant": PublicProfile, "contacts": Contacts}}`.
Цель из другого события или сам участник → `400`. Нет цели → `404`. Повторный запрос с тем же `target_id` заменяет прежнее действие.

### `GET /matches`
Ответ `200`: `[{"participant": PublicProfile, "contacts": Contacts}]`, новые сверху.

### Дополнительные поля анкеты (необязательные)
В `ParticipantCreate` (`POST /events/{slug}/participants`, `PUT /me`) и `PublicProfile`: `level` (`student|junior|middle|senior|lead|founder|null`), `skills` (до 12 тегов, каждый до 30 символов), `languages` (до 5, каждый до 20; `kk|ru|en` приводятся к нижнему регистру), `work_format` (`offline|online|hybrid|null`), `bio` (до 280). Старые участники отдаются с `null`/`[]`. Навыки добавляются в текст `offer` при расчёте вектора.

### Аватарки
- `PUT /me/avatar` (токен участника, лимит 20/мин): `{"data_url": "data:image/(jpeg|png|webp);base64,..."}`, ≤ 600 КБ после декодирования, проверка сигнатуры; `200 {"avatar_url": "/participants/{id}/avatar?v=N"}`; `413` слишком большой, `415` тип/сигнатура, `422` base64.
- `DELETE /me/avatar` → `{"avatar_url": null}`.
- `GET /participants/{id}/avatar` (публичный): байты, `Content-Type`, `Cache-Control: public, max-age=31536000, immutable` (версия в `?v=`); `404`, если аватарки нет.
- `PublicProfile.avatar_url` — относительный URL или `null` (версия хранится в `participants.avatar_version`, N+1 нет). Клиент добавляет базу API (`avatarSrc()`).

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

## Карта мероприятия и активность

Живая карта: зоны на плане, кто где находится, мэтчи линиями. Контакты и токены в ответах не отдаются.

| Метод и путь | Доступ | Описание |
|---|---|---|
| `GET /events/{slug}/map` | публичный | `{enabled, plan_url, zones[{id,name,emoji?,x,y,color?}], show_matches, nodes[{id,name,role,avatar_url,zone_id,card_code}], edges[{a,b}], counts{zone_id:n}, total, updated_at}`. До 300 узлов; скрытые участники (`map_visible=false`) не включаются; `edges` — только взаимные лайки (и только если `show_matches`); отметка старше 3 часов считается истёкшей (`zone_id=null`). Боты включены. |
| `PUT /events/{slug}/map` | `X-Admin-Token` | `{zones?, show_matches?, enabled?}` (любое поле можно опустить). До 20 зон; `id` — `^[a-z0-9_-]{1,24}$`, уникальный; `name` ≤ 40; `emoji` ≤ 4; `x`,`y` — 0..100 (% плана); `color` — `#rrggbb`. Отметки в удалённых зонах снимаются. Возвращает карту. |
| `PUT /events/{slug}/map/plan` | `X-Admin-Token` | `{data_url}`: jpeg/png/webp до 2 МБ, тип проверяется по сигнатуре (415/413/422). Возвращает карту. |
| `DELETE /events/{slug}/map/plan` | `X-Admin-Token` | Убирает план (204). |
| `GET /events/{slug}/map/plan` | публичный | Байты плана; `plan_url` из карты содержит `?v=<версия>`, кэш `immutable`. |
| `POST /me/checkin` | `X-Participant-Token` | `{zone_id}`; `null` — «Ушёл». Неизвестная зона — 422, карта выключена — 409. Лимит 30/мин. Счётчик `checkins_count` растёт только при смене зоны или после истечения прежней отметки. |
| `GET /me/map-state` | участник | `{zone_id, visible}` — текущая отметка и видимость. |
| `POST /me/map-visibility` | участник | `{visible}` — показывать ли меня на карте (по умолчанию да). |
| `GET /me/activity` | участник | `{score 0..100, rank, total, breakdown[{label,value,points,max_points}]}`. Баллы: заполненность анкеты до 30, лайки по 2 (до 20), взаимные мэтчи по 8 (до 25), отметки «Я здесь» по 5 (до 15), Telegram 10. Боты в рейтинге не участвуют. |
| `GET /events/{slug}/activity/top` | `X-Admin-Token` | Топ-10 `[{name, score}]` для награды NFC-картой мероприятия. |

Блок хаба `{"id": "map", "type": "map"}` (встроенный, не более одного) — кнопка «Карта мероприятия» на странице события; в раскладке по умолчанию стоит после кнопки входа. Веб: `/e/{slug}/map`, режим для большого экрана — `/e/{slug}/map?screen=1`.

## Telegram-уведомления о мэтчах

`GET /me` дополнительно возвращает `telegram_link` (`https://t.me/<bot>?start=<код>` или `null`, если бот не настроен) и `telegram_connected` (участник уже привязал чат). Код в ссылке — отдельный одноразовый `tg_link_code`, не токен входа.

### `POST /telegram/webhook`
Вебхук Telegram (не для клиентов). Бот выключен (нет `TELEGRAM_BOT_TOKEN`/`TELEGRAM_BOT_USERNAME`) → `404`. Если задан `TELEGRAM_WEBHOOK_SECRET`, заголовок `X-Telegram-Bot-Api-Secret-Token` обязан совпасть, иначе `403`. Обрабатывается только `message.text` с `/start [код]`: с кодом чат привязывается к участнику, без кода бот присылает описание. Ответ всегда `200 {"ok": true}`.

При взаимном мэтче через `POST /likes` уведомление получает только вторая сторона (если привязала Telegram): имя, роль и контакты инициатора. Боты-демо уведомления не получают.

## Правила приватности

- Контакты другого участника API отдаёт только после взаимного `like`.
- В объяснение (`reason`, `icebreaker`) никогда не попадают контакты.
- Текст профиля считается недоверенным вводом.
