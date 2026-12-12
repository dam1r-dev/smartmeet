"""Очистка участников события (из папки backend):

    python -m scripts.clear_participants --slug demo [--bots-only] [--name "Новое имя"] [--tagline "..."] [--yes]

По умолчанию удаляет ВСЕХ участников события (лайки удаляются каскадом, материалы и конфиг события остаются).
--bots-only удаляет только демо-ботов. Без --yes покажет событие, хост БД и число удаляемых,
затем попросит ввести slug для подтверждения. Необратимо — на проде сначала проверьте хост БД.
"""
import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import delete, func, select  # noqa: E402

from app.db import SessionLocal  # noqa: E402
from app.models import Event, Like, Material, Participant  # noqa: E402
from app.schemas import normalize_config  # noqa: E402
from app.service import event_config  # noqa: E402


def count_targets(db, event: Event, bots_only: bool) -> int:
    q = select(func.count()).select_from(Participant).where(Participant.event_id == event.id)
    if bots_only:
        q = q.where(Participant.is_bot.is_(True))
    return db.scalar(q) or 0


def clear_participants(db, event: Event, bots_only: bool = False, name: str | None = None,
                       tagline: str | None = None) -> dict:
    """Удаляет участников (лайки уходят каскадом по FK ondelete=CASCADE), опционально правит имя/tagline."""
    likes_before = db.scalar(select(func.count()).select_from(Like)) or 0
    q = delete(Participant).where(Participant.event_id == event.id)
    if bots_only:
        q = q.where(Participant.is_bot.is_(True))
    deleted = db.execute(q).rowcount
    if name:
        event.name = name.strip()
    if tagline is not None:
        cfg = event_config(event)
        cfg.tagline = tagline.strip() or None
        event.config = normalize_config(cfg).model_dump()
    db.commit()
    likes_after = db.scalar(select(func.count()).select_from(Like)) or 0
    return {
        "participants_deleted": deleted,
        "likes_deleted": likes_before - likes_after,
        "participants_left": count_targets(db, event, False),
        "materials_kept": db.scalar(select(func.count()).select_from(Material).where(Material.event_id == event.id)) or 0,
    }


def main(argv=None, session_factory=None) -> int:
    for stream in (sys.stdout, sys.stderr):  # кириллица в консоли Windows
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="Удалить участников события SmartMeet")
    ap.add_argument("--slug", required=True, help="slug события, например demo")
    ap.add_argument("--bots-only", action="store_true", help="удалить только демо-ботов")
    ap.add_argument("--name", help="новое название события")
    ap.add_argument("--tagline", help="новый подзаголовок (до 140 символов)")
    ap.add_argument("--yes", action="store_true", help="не спрашивать подтверждение")
    a = ap.parse_args(argv)
    if a.tagline is not None and len(a.tagline) > 140:
        ap.error("tagline: максимум 140 символов")
    if a.name is not None and not 1 <= len(a.name.strip()) <= 120:
        ap.error("name: 1..120 символов")

    with (session_factory or SessionLocal)() as db:
        event = db.scalar(select(Event).where(Event.slug == a.slug.lower()))
        if event is None:
            print(f"Событие '{a.slug}' не найдено", file=sys.stderr)
            return 1
        n = count_targets(db, event, a.bots_only)
        if not a.yes:
            host = db.get_bind().url.host or "?"  # только hostname, без пароля
            print(f"Событие: {event.name} (/e/{event.slug})")
            print(f"База данных: {host}")
            print(f"Будет удалено участников: {n}" + (" (только боты)" if a.bots_only else " (все)"))
            if input(f"Для подтверждения введите slug '{event.slug}': ").strip() != event.slug:
                print("Отменено.")
                return 1
        res = clear_participants(db, event, a.bots_only, a.name, a.tagline)
    print(f"Удалено участников: {res['participants_deleted']}, лайков (каскадом): {res['likes_deleted']}")
    print(f"Осталось участников: {res['participants_left']}, материалов сохранено: {res['materials_kept']}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
