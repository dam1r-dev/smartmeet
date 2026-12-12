# Настройки события и экран организатора — контракт

Дополняет `docs/API.md`. Всё, что здесь не описано, работает как раньше.

## 1. EventConfig

Хранится в `events.config` (JSON). У нового события — значения по умолчанию ниже.

```jsonc
{
  "theme": "minimal",            // "glass" | "minimal" | "badge"
  "accent": "#2f8cff",           // ^#[0-9a-fA-F]{6}$
  "logo": null,                  // null | data:image/(png|jpeg|webp|svg+xml);base64,... | https://...  (строка ≤ 300 000 символов)
  "tagline": null,               // null | строка ≤ 140 (дата, место, подзаголовок)
  "scenario": "conference",      // "hackathon" | "jobfair" | "conference" | "custom"
  "weights": {"mutual": 0.55, "interest": 0.20, "goal": 0.25},
  "goals": ["team","job","hire","cofounder","mentor","mentee","partners","networking"],  // ≥1, без повторов, из enum Goal
  "fields": [],                  // свои вопросы анкеты, ≤ 8, см. ниже
  "modules": {"badge": true, "materials": true, "telegram": false, "sponsor_report": false, "github": false}
}
```

Поле анкеты:
```jsonc
{ "id": "track",                 // ^[a-z][a-z0-9_]{0,29}$, уникален в списке
  "label": "Трек хакатона",      // 1..80
  "type": "select",              // "text" | "select"
  "options": ["AI", "FinTech"],  // только для select: 1..20 строк по 1..40; для text — пустой список
  "required": true }
```

Сценарии (пресеты весов). Если `scenario != "custom"`, сервер при сохранении **перезаписывает** `weights` пресетом:

| scenario | mutual | interest | goal | смысл |
|---|---|---|---|---|
| hackathon | 0.50 | 0.15 | 0.35 | собрать команды |
| jobfair | 0.45 | 0.10 | 0.45 | соискатель ↔ работодатель |
| conference | 0.55 | 0.20 | 0.25 | нетворкинг (текущая формула) |
| custom | из запроса | | | каждый вес 0..1, сумма > 0, сервер нормирует сумму к 1 |

Сценарий также меняет матрицу совместимости целей G (`SCENARIO_GOALS` в `backend/app/matching/scoring.py`): на хакатоне главное «команда↔команда» и «ментор↔менти», на ярмарке вакансий — «работа↔найм», прочие пары почти обнуляются; conference и custom используют базовую матрицу. Для демо превью лучше смотреть глазами HR-менеджера (Айгерим): разница между хакатоном и ярмаркой максимальна.

Рекомендуемые цели для пресета (подставляет **только фронт** при клике на сценарий, организатор может поменять):
hackathon → team, mentor, mentee, networking; jobfair → job, hire, networking; conference → все.

`modules`: в MVP реально работают `badge` и `materials` (флаги для фронта); `telegram`, `sponsor_report`, `github` — флаги «скоро», хранятся, ни на что не влияют.

## 2. Изменения API

### Токен организатора
`POST /events` теперь возвращает всё, что `EventOut`, **плюс** `admin_token` (строка, показывается один раз; в БД — sha256 в `events.admin_token_hash`).
Админ-эндпоинты требуют заголовок `X-Admin-Token`: нет заголовка → 401, неверный → 403.

### EventOut
Добавлено поле `config: EventConfig` (полностью, секретов в нём нет). Возвращается из `GET /events/{slug}`, `GET /me` и т.д.

### GET /events/{slug}/admin  (X-Admin-Token)
```jsonc
{ "event": EventOut,
  "stats": {"participants": 30, "likes": 12, "matches": 3},     // matches = число взаимных пар
  "participants": [{"id": "...", "name": "Алия", "role": "Data Scientist"}] }  // по created_at, максимум 500
```

### PUT /events/{slug}  (X-Admin-Token)
Тело: `{"name"?: str 1..200, "config": EventConfig}` → `EventOut` (с применённым пресетом и нормированными весами).
Ошибки валидации → 422.

### POST /events/{slug}/preview  (X-Admin-Token)
Рекомендации «глазами участника» с **несохранённым** конфигом — для живого превью.
Тело: `{"config": EventConfig, "participant_id"?: uuid, "limit"?: 1..10 = 5}`.
Если `participant_id` нет — берётся первый участник по `created_at`. Лайки не исключаются.
Ответ: `{"viewer": PublicProfile | null, "recommendations": [Recommendation]}` (при < 2 участниках — `viewer` может быть null, список пустой).
Учитывается `config.weights` (с пресетом) и `config.goals` не учитывается (только веса).

### Recommendation
Добавлено `breakdown: {"mutual": float, "interest": float, "goal": float}` — компоненты 0..1 до умножения на веса (M, I, G из формулы). `score` = взвешенная сумма с весами события.

### Анкета участника
`ParticipantCreate` получает `answers: dict[str, str]` (по умолчанию `{}`):
- ключи только из `config.fields[].id` (лишние → 422);
- `required` поля обязательны и непустые;
- `select` — при `allow_other: true` (по умолчанию) любое непустое значение до 80 символов (`options` — подсказки), при `allow_other: false` строго значение из `options`; `text` — до 200 символов.
- `FormField.allow_other: bool = true` — только для `type: "select"`.
`goal` должен входить в `config.goals`, иначе 422.
`PublicProfile` получает `answers: dict[str, str]`.

`GET /recommendations` и `/matches` считают Score с `config.weights` события.

## 3. Демо
`scripts.seed_demo` ставит событию `demo` токен организатора из env `DEMO_ADMIN_TOKEN` (по умолчанию `demo-admin`) и печатает его. Только для локального демо.

## 4. Веб

- `/organizer` — создать событие (название, необязательный slug) → `admin_token` в `localStorage["smartmeet:admin:{slug}"]` → переход на `/e/{slug}/admin`.
- `/e/{slug}/admin` — экран организатора: слева настройки, справа живое превью телефона. Если токена нет — поле «Токен организатора».
- Участник: `/e/{slug}` показывает только разрешённые цели и свои вопросы; лента и все экраны берут `theme`, `accent`, `logo`, `tagline` из конфига.
