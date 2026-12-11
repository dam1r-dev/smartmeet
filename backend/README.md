# SmartMeet backend

FastAPI + SQLAlchemy 2 + PostgreSQL/pgvector. Контракт API: `../docs/API.md`.

Все команды ниже для PowerShell.

## 1. База данных

Из корня проекта:

```powershell
docker compose up -d db
```

## 2. Окружение и зависимости

```powershell
cd backend
py -3.12 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Настройки читаются из переменных окружения или `backend/.env` (см. `../.env.example`):
`DATABASE_URL`, `EMBEDDER` (`hash` | `e5`), `CORS_ORIGINS`. Значения по умолчанию подходят для docker compose.

## 3. Запуск

```powershell
uvicorn app.main:app --reload
```

Таблицы и расширение `vector` создаются при старте. Проверка: `curl http://localhost:8000/health`.

## 4. Демо-данные

```powershell
python -m scripts.seed_demo
```

Создаёт событие `demo` (30 вымышленных участников). Повторный запуск пересоздаёт событие.

## 5. Тесты

Нужна запущенная БД из шага 1. Тесты сами создают базу `smartmeet_test`.

```powershell
pytest
```

Другой адрес админ-подключения: `$env:TEST_ADMIN_URL = "postgresql+psycopg://user:pass@host:5432/postgres"`.

## 6. Эмбеддинги e5

По умолчанию `EMBEDDER=hash` (без скачивания моделей). Для `intfloat/multilingual-e5-small`:

```powershell
pip install -r requirements-e5.txt
$env:EMBEDDER = "e5"
uvicorn app.main:app --reload
```

Векторы разных эмбеддеров несовместимы: после смены `EMBEDDER` перезапустите сид или пересоздайте участников.

## Структура

- `app/matching/embedder.py` — `HashEmbedder`, `E5Embedder`
- `app/matching/scoring.py` — перцентили, гармоническое среднее, матрица целей, MMR
- `app/matching/explain.py` — шаблонный `Explainer` (без контактов)
- `app/routes/` — эндпоинты; `app/models.py`, `app/schemas.py`
- Мэтч вычисляется из взаимных `like`; время мэтча = время более позднего лайка.

## 7. Telegram-бот (уведомления о мэтчах)

1. В Telegram напишите @BotFather → `/newbot` → получите токен и username бота.
2. Задайте переменные (`backend/.env` или Render): `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME` (без @), `TELEGRAM_WEBHOOK_SECRET` (любая случайная строка).
3. Зарегистрируйте вебхук (нужен публичный https-адрес API):

```powershell
python -m scripts.set_telegram_webhook https://<api-host>
python -m scripts.set_telegram_webhook --info   # проверить текущий вебхук
```

Без токена и username бот выключен: `/me` отдаёт `telegram_link: null`, UI кнопку не показывает.
