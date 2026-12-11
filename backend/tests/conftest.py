import os

# тесты детерминированы и не качают модель, даже если в .env стоит EMBEDDER=e5
os.environ["EMBEDDER"] = "hash"
os.environ["PLATFORM_KEY"] = PLATFORM_KEY = "test-platform-key"
# тесты не должны зависеть от локального бота в backend/.env
for _k in ("TELEGRAM_BOT_TOKEN", "TELEGRAM_BOT_USERNAME", "TELEGRAM_WEBHOOK_SECRET"):
    os.environ[_k] = ""

import pytest  # noqa: E402
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

ADMIN_URL = os.environ.get("TEST_ADMIN_URL", "postgresql+psycopg://smartmeet:smartmeet@localhost:5432/postgres")
TEST_DB = "smartmeet_test"


@pytest.fixture(scope="session")
def test_engine():
    admin = create_engine(ADMIN_URL, isolation_level="AUTOCOMMIT", connect_args={"connect_timeout": 3})
    try:
        admin.connect().close()
    except Exception as exc:  # БД недоступна: API-тесты пропускаем
        pytest.skip(f"Postgres недоступен: {type(exc).__name__}")
    with admin.connect() as c:
        if not c.scalar(text("SELECT 1 FROM pg_database WHERE datname=:n"), {"n": TEST_DB}):
            c.execute(text(f'CREATE DATABASE "{TEST_DB}"'))
    admin.dispose()
    url = make_url(ADMIN_URL).set(database=TEST_DB)
    from app import db as dbmod

    eng = dbmod.make_engine(url.render_as_string(hide_password=False))
    dbmod.init_db(eng)
    dbmod.Base.metadata.drop_all(eng)
    dbmod.init_db(eng)
    yield eng
    eng.dispose()


@pytest.fixture()
def client(test_engine):
    from fastapi.testclient import TestClient
    from sqlalchemy.orm import sessionmaker

    from app import db as dbmod
    from app.main import app

    Session = sessionmaker(bind=test_engine, expire_on_commit=False)

    def override():
        with Session() as s:
            yield s

    app.dependency_overrides[dbmod.get_session] = override
    with test_engine.begin() as c:
        c.execute(text("TRUNCATE likes, materials, participants, events CASCADE"))
    from app.deps import current_participant  # noqa: F401

    # lifespan вызывает init_db на боевом engine; в тестах не нужен
    from app import ratelimit

    ratelimit.reset()  # лимиты не текут между тестами
    c = TestClient(app, headers={"X-Platform-Key": PLATFORM_KEY})
    yield c
    app.dependency_overrides.clear()
