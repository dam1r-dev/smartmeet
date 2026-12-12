# ВНИМАНИЕ: скрипт УДАЛЯЕТ и пересоздаёт демо-событие 'demo' — все реальные участники будут потеряны.
# Никогда не запускать на проде после реальных регистраций (для очистки есть scripts/clear_participants.py).
"""Засев демо-события: python -m scripts.seed_demo (из папки backend). Пересоздаёт событие 'demo'."""
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import delete, select  # noqa: E402

from app.db import SessionLocal, init_db  # noqa: E402
from app.deps import hash_token, new_token  # noqa: E402
from app.models import Event, Material, Participant  # noqa: E402
from app.schemas import EventConfig, normalize_config  # noqa: E402
from app.service import compute_vectors  # noqa: E402

# (имя, роль, offer, seek, interests, goal)
PEOPLE = [
    ("Алия", "Data Scientist", "ML-модели, обучение нейросетей, анализ данных на Python", "Фронтенд-разработчика в команду на хакатон", ["ML", "EdTech", "AI"], "team"),
    ("Данияр", "Frontend-разработчик", "React, Next.js, TypeScript, интерфейсы мобильных веб-приложений", "ML-инженера и бэкендера в команду", ["AI", "EdTech", "Web"], "team"),
    ("Мадина", "Backend-разработчик", "FastAPI, PostgreSQL, проектирование API и микросервисов", "Дизайнера и продакта для стартапа", ["FinTech", "Cloud", "Backend"], "cofounder"),
    ("Тимур", "ML-инженер", "NLP, эмбеддинги, поиск по документам, RAG", "Команду для хакатона по AI", ["AI", "NLP", "Search"], "team"),
    ("Сабина", "UI/UX-дизайнер", "Дизайн интерфейсов в Figma, прототипы, исследование пользователей", "Разработчиков, которые воплотят дизайн", ["Design", "EdTech", "Mobile"], "team"),
    ("Ерлан", "Product Manager", "Формулирование гипотез, customer development, метрики продукта", "Технического сооснователя для стартапа", ["FinTech", "Startups", "Product"], "cofounder"),
    ("Айгерим", "HR-менеджер", "Вакансии junior и middle в IT-компании, стажировки", "Талантливых разработчиков и аналитиков для найма", ["Hiring", "Education", "Career"], "hire"),
    ("Нурлан", "Инвестор", "Ранние инвестиции в стартапы, нетворк в Казахстане и Азии", "Сильные команды в FinTech и AI на ранней стадии", ["Startups", "FinTech", "AI"], "partners"),
    ("Диана", "Ментор, Staff Engineer", "Менторство по backend-архитектуре и карьерному росту", "Начинающих разработчиков, которым нужен ментор", ["Backend", "Career", "Cloud"], "mentor"),
    ("Арман", "Студент, junior backend", "Python, Django, базовый SQL, готов быстро учиться", "Ментора по backend и стажировку", ["Backend", "Career", "Python"], "mentee"),
    ("Камила", "Frontend-разработчик", "Vue, Nuxt, анимации, доступность", "Работу или стажировку во фронтенд-команде", ["Web", "Design", "Mobile"], "job"),
    ("Бауыржан", "DevOps-инженер", "Docker, Kubernetes, CI/CD, облачная инфраструктура", "Стартапы, которым нужна инфраструктура", ["Cloud", "DevOps", "Security"], "partners"),
    ("Томирис", "Data Analyst", "SQL, дашборды, A/B-тесты, продуктовая аналитика", "Продакта и команду с данными", ["Analytics", "Product", "FinTech"], "team"),
    ("Асхат", "Mobile-разработчик", "Flutter, Kotlin, публикация приложений в сторах", "Дизайнера и бэкендера для мобильного приложения", ["Mobile", "EdTech", "Games"], "team"),
    ("Жанна", "Tech Recruiter", "Открытые позиции backend и ML в продуктовой компании", "Сильных ML-инженеров и бэкендеров", ["Hiring", "AI", "Career"], "hire"),
    ("Руслан", "ML-инженер", "Компьютерное зрение, PyTorch, деплой моделей", "Работу в AI-компании или сильную команду", ["AI", "Computer Vision", "Robotics"], "job"),
    ("Самал", "Founder, EdTech", "Опыт запуска образовательной платформы, связи со школами", "Технического кофаундера с опытом backend", ["EdTech", "Startups", "Education"], "cofounder"),
    ("Олжас", "Security-инженер", "Аудит безопасности веб-приложений, pentest", "Партнёров и клиентов для услуг по безопасности", ["Security", "Cloud", "FinTech"], "partners"),
    ("Мария", "Product Designer", "Дизайн-системы, брендинг, motion-дизайн", "Команду с сильным разработчиком", ["Design", "Startups", "Games"], "team"),
    ("Кайрат", "Ментор, CTO", "Помогаю стартапам с технической стратегией и наймом", "Основателей, которым нужна консультация", ["Startups", "Cloud", "Hiring"], "mentor"),
    ("Лаура", "Студентка, ML", "Python, scikit-learn, курсовые по NLP, хочу практики", "Ментора по машинному обучению", ["AI", "NLP", "Education"], "mentee"),
    ("Тимофей", "Fullstack-разработчик", "Node.js, React, быстрое прототипирование MVP", "Продакта и дизайнера в команду", ["Startups", "Web", "Product"], "team"),
    ("Эльвира", "QA-инженер", "Автотесты, Playwright, тестирование API", "Работу в продуктовой команде", ["Quality", "Web", "Career"], "job"),
    ("Виктор", "Бизнес-аналитик", "Требования, процессы, интеграции банковских систем", "Партнёров по цифровизации финансовых сервисов", ["FinTech", "Analytics", "Product"], "partners"),
    ("Назгуль", "Game-разработчик", "Unity, C#, игровые механики и прототипы", "Художника и композитора для игры на джем", ["Games", "Design", "Mobile"], "team"),
    ("Ильяс", "Data Engineer", "Airflow, Spark, потоковая обработка данных", "Ментора и интересные задачи с большими данными", ["Analytics", "Cloud", "Backend"], "mentee"),
    ("Рита", "Marketing-менеджер", "Запуск продукта, контент, performance-маркетинг", "Стартапы, которым нужен рост пользователей", ["Startups", "Product", "Social"], "partners"),
    ("Азамат", "Blockchain-разработчик", "Solidity, смарт-контракты, интеграция кошельков", "Кофаундера в Web3-проект", ["Blockchain", "FinTech", "Security"], "cofounder"),
    ("Гульмира", "Venture-партнёр", "Менторство и инвестиции в EdTech и HealthTech", "Стартапы на ранней стадии для знакомства", ["EdTech", "HealthTech", "Startups"], "networking"),
    ("Данил", "Студент, любитель технологий", "Любопытство, быстро учусь, пишу на Python", "Новые знакомства и идеи для проектов", ["AI", "Games", "Web"], "networking"),
]

# демо-контакты: telegram-ники ботов (ненастоящие)
TG = {
    "Алия": "aliya_ds", "Данияр": "daniyar_front", "Мадина": "madina_api", "Тимур": "timur_nlp", "Сабина": "sabina_ux",
    "Ерлан": "erlan_pm", "Айгерим": "aigerim_hr", "Нурлан": "nurlan_invest", "Диана": "diana_mentor", "Арман": "arman_py",
    "Камила": "kamila_vue", "Бауыржан": "bauyrzhan_ops", "Томирис": "tomiris_data", "Асхат": "askhat_mobile", "Жанна": "zhanna_rec",
    "Руслан": "ruslan_cv", "Самал": "samal_edtech", "Олжас": "olzhas_sec", "Мария": "maria_design", "Кайрат": "kairat_cto",
    "Лаура": "laura_ml", "Тимофей": "timofey_fs", "Эльвира": "elvira_qa", "Виктор": "viktor_ba", "Назгуль": "nazgul_games",
    "Ильяс": "ilyas_de", "Рита": "rita_mkt", "Азамат": "azamat_web3", "Гульмира": "gulmira_vc", "Данил": "danil_tech",
}

TRACKS = ["AI", "FinTech", "EdTech", "Open"]

# демо-заглушки: ссылки не настоящие
MATERIALS = [
    ("photo", "Фотоальбом хакатона", "https://photos.google.com/share/demo-hackathon-album"),
    ("video", "Запись открытия и питчей", "https://youtube.com/watch?v=demo-hackathon"),
    ("slides", "Презентации спикеров", "https://docs.google.com/presentation/d/demo-hackathon-slides"),
    ("link", "Результаты и рейтинг команд", "https://example.com/hackathon/results"),
]


PROGRAM = [
    {"time": "10:00", "title": "Регистрация и welcome-кофе", "note": "Получите бейдж и найдите свою команду"},
    {"time": "10:30", "title": "Открытие: AI в Казахстане", "speaker": "Кайрат, CTO"},
    {"time": "11:15", "title": "Воркшоп: RAG и поиск по документам за 45 минут", "speaker": "Тимур, ML-инженер"},
    {"time": "12:30", "title": "Старт хакатона, формирование команд", "note": "Используйте SmartMeet, чтобы найти недостающих участников"},
    {"time": "13:30", "title": "Обед и нетворкинг"},
    {"time": "15:00", "title": "Менторские сессии", "speaker": "Диана, Staff Engineer", "note": "Запись у стойки организаторов"},
    {"time": "17:00", "title": "Питчи команд и работа жюри"},
    {"time": "18:00", "title": "Награждение и закрытие"},
]


def _track(interests: list[str]) -> str:
    for t in ("AI", "FinTech", "EdTech"):
        if t in interests:
            return t
    return "Open"


def main():
    for stream in (sys.stdout, sys.stderr):  # кириллица в консоли Windows
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    from sqlalchemy.engine import make_url

    from app.config import settings

    local = (make_url(settings.database_url).host or "localhost") in ("localhost", "127.0.0.1", "::1")
    env_token = os.environ.get("DEMO_ADMIN_TOKEN", "")
    if not local and not env_token:
        sys.exit("БД не локальная: задайте DEMO_ADMIN_TOKEN (дефолтный 'demo-admin' разрешён только для локальной БД).")
    init_db()
    with SessionLocal() as db:
        old = db.scalar(select(Event).where(Event.slug == "demo"))
        if old:
            db.execute(delete(Participant).where(Participant.event_id == old.id))
            db.delete(old)
            db.commit()
        admin_token = env_token or "demo-admin"
        cfg = normalize_config(EventConfig(
            tagline="AI Hackathon Almaty · 14 декабря",
            date_text="14 декабря 2026, 10:00–18:00", event_date="2026-12-14", place="Narxoz University, Алматы", program=PROGRAM, scenario="hackathon",
            card_design={"material": "holo", "base": "#0d1b3a", "title": "AI Hackathon", "subtitle": "Almaty · 14.12"},
            fields=[{"id": "track", "label": "Трек", "type": "select", "options": TRACKS, "required": False}],
        ))
        ev = Event(slug="demo", name="SmartMeet Demo", config=cfg.model_dump(), admin_token_hash=hash_token(admin_token))
        db.add(ev)
        db.flush()
        for n, (name, role, offer, seek, interests, goal) in enumerate(PEOPLE, 1):
            o, s, i = compute_vectors(offer, seek, interests, role)
            db.add(Participant(
                event_id=ev.id, name=name, role=role, offer=offer, seek=seek, interests=interests,
                goal=goal, answers={"track": _track(interests)}, contacts={"telegram": f"@{TG[name]}"}, is_bot=True,
                token_hash=hash_token(new_token()), offer_vec=o, seek_vec=s, interest_vec=i,
            ))
        for kind, title, url in MATERIALS:
            db.add(Material(event_id=ev.id, kind=kind, title=title, url=url))
        db.commit()
        first = db.scalar(select(Participant).where(Participant.event_id == ev.id, Participant.name == "Алия"))
        sample = first.card_code
    print(f"Создано событие demo, участников: {len(PEOPLE)}, материалов: {len(MATERIALS)}")
    print(f"Пример карты (Алия): /c/{sample}")
    if local:
        print(f"Токен организатора (X-Admin-Token): {admin_token}")
    else:
        print(f"Токен организатора задан из DEMO_ADMIN_TOKEN (длина {len(admin_token)}); не печатается для нерелокальной БД")


if __name__ == "__main__":
    main()
