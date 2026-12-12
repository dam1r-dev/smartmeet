"""Шаблонные объяснения без LLM. Контакты не используются."""
from __future__ import annotations

from typing import Protocol

MAX_FIELD = 80

GOAL_TEXT = {
    "team": "ищет команду",
    "job": "ищет работу или стажировку",
    "hire": "нанимает",
    "cofounder": "ищет кофаундера",
    "mentor": "хочет быть ментором",
    "mentee": "ищет ментора",
    "partners": "ищет партнёров",
    "networking": "просто знакомится",
    "investor_seek": "ищет инвестора",
    "investor": "инвестирует в стартапы",
}


def clip(s: str, n: int = MAX_FIELD) -> str:
    s = " ".join((s or "").split())
    return s if len(s) <= n else s[: n - 1].rstrip() + "…"


class Explainer(Protocol):
    def explain(self, me: dict, other: dict) -> tuple[str, str]:
        """Принимает dict с name, role, offer, seek, interests, goal. Возвращает (reason, icebreaker)."""
        ...


class TemplateExplainer:
    def explain(self, me: dict, other: dict) -> tuple[str, str]:
        name = clip(other["name"], 40)
        parts = [f"Вы ищете {clip(me['seek'])}, а {name} предлагает {clip(other['offer'])}."]
        if other.get("goal") == "other":
            gt = clip(other.get("goal_text") or "", 60)
            g = f"цель: {gt}" if gt else None
        else:
            g = GOAL_TEXT.get(other.get("goal", ""))
        if g:
            parts.append(f"{name} {g}.")
        mine = {i.lower(): i for i in me.get("interests", [])}
        common = [clip(o, 40) for o in other.get("interests", []) if o.lower() in mine]
        if common:
            parts.append("Общие интересы: " + ", ".join(common[:3]) + ".")
        else:
            parts.append(f"{name} ищет {clip(other['seek'])}.")
        reason = " ".join(parts)
        if common:
            ice = f"Привет, {name}! Я тоже интересуюсь темой «{common[0]}». Расскажешь, чем занимаешься?"
        else:
            ice = f"Привет, {name}! Ты ещё ищешь {clip(other['seek'], 60)}? Я могу помочь: {clip(me['offer'], 60)}."
        return reason, ice


def get_explainer() -> Explainer:
    return TemplateExplainer()
