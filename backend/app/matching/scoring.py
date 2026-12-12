"""Чистые функции мэтчинга на numpy (PLAN.md, раздел 3)."""
from __future__ import annotations

import numpy as np

W_M, W_I, W_G = 0.55, 0.20, 0.25
MMR_LAMBDA = 0.7
MIN_OTHERS_FOR_PERCENTILE = 3

# (goal_i, goal_j) -> совместимость. "networking" и "other" с любым = 0.5, остальное 0.3.
GOAL_COMPAT: dict[tuple[str, str], float] = {
    ("team", "team"): 1.0,
    ("job", "hire"): 1.0,
    ("hire", "job"): 1.0,
    ("cofounder", "cofounder"): 1.0,
    ("mentee", "mentor"): 1.0,
    ("mentor", "mentee"): 1.0,
    ("partners", "partners"): 0.8,
    ("investor_seek", "investor"): 1.0,
    ("investor", "investor_seek"): 1.0,
    ("investor_seek", "cofounder"): 0.5,
    ("cofounder", "investor_seek"): 0.5,
    ("investor_seek", "partners"): 0.5,
    ("partners", "investor_seek"): 0.5,
    ("investor", "hire"): 0.4,
    ("hire", "investor"): 0.4,
    ("investor", "partners"): 0.4,
    ("partners", "investor"): 0.4,
}
GOAL_NETWORKING = 0.5
GOAL_DEFAULT = 0.3


def _sym(pairs: dict[tuple[str, str], float]) -> dict[tuple[str, str], float]:
    return {**pairs, **{(b, a): v for (a, b), v in pairs.items()}}


# Сценарий события меняет не только веса, но и то, какие цели считаются совместимыми.
# (таблица пар, значение для networking, значение по умолчанию)
SCENARIO_GOALS: dict[str, tuple[dict[tuple[str, str], float], float, float]] = {
    "hackathon": (_sym({
        ("team", "team"): 1.0, ("cofounder", "cofounder"): 0.9, ("mentee", "mentor"): 0.9,
        ("team", "mentor"): 0.6, ("team", "cofounder"): 0.6, ("partners", "partners"): 0.4,
        ("job", "hire"): 0.25, ("investor_seek", "investor"): 0.7, ("investor_seek", "cofounder"): 0.4,
    }), 0.35, 0.1),
    "jobfair": (_sym({
        ("job", "hire"): 1.0, ("mentee", "mentor"): 0.5, ("mentee", "hire"): 0.6,
        ("job", "mentor"): 0.4, ("partners", "partners"): 0.3, ("team", "team"): 0.2,
        ("investor_seek", "investor"): 0.4, ("investor", "hire"): 0.3,
    }), 0.25, 0.05),
}


def goal_compat(gi: str, gj: str, scenario: str | None = None) -> float:
    if scenario in SCENARIO_GOALS:
        table, net, default = SCENARIO_GOALS[scenario]
        if (gi, gj) in table:
            return table[(gi, gj)]
        return net if "networking" in (gi, gj) or "other" in (gi, gj) else default
    if (gi, gj) in GOAL_COMPAT:
        return GOAL_COMPAT[(gi, gj)]
    if "networking" in (gi, gj) or "other" in (gi, gj):
        return GOAL_NETWORKING
    return GOAL_DEFAULT


def cosine_matrix(a: np.ndarray, b: np.ndarray) -> np.ndarray:
    """cos между строками a (n,d) и b (m,d)."""
    a = np.asarray(a, dtype=np.float64)
    b = np.asarray(b, dtype=np.float64)
    an = np.linalg.norm(a, axis=1, keepdims=True)
    bn = np.linalg.norm(b, axis=1, keepdims=True)
    an[an == 0] = 1.0
    bn[bn == 0] = 1.0
    return (a / an) @ (b / bn).T


def to_percentiles(cos: np.ndarray) -> np.ndarray:
    """Квадратная матрица cos (n,n) -> перцентили (ранг/(m-1)) по всем парам i!=j.
    Диагональ = 0. Если других участников < 3, то (cos+1)/2."""
    n = cos.shape[0]
    out = np.zeros_like(cos, dtype=np.float64)
    if n < 2:
        return out
    mask = ~np.eye(n, dtype=bool)
    if n - 1 < MIN_OTHERS_FOR_PERCENTILE:
        out[mask] = (cos[mask] + 1.0) / 2.0
        return out
    vals = cos[mask]
    m = vals.size
    order = np.argsort(vals, kind="stable")
    ranks = np.empty(m, dtype=np.float64)
    ranks[order] = np.arange(m)
    # одинаковые значения получают средний ранг
    sorted_vals = vals[order]
    i = 0
    while i < m:
        j = i
        while j + 1 < m and sorted_vals[j + 1] == sorted_vals[i]:
            j += 1
        if j > i:
            ranks[order[i : j + 1]] = (i + j) / 2.0
        i = j + 1
    out[mask] = ranks / (m - 1)
    return out


def harmonic(f_ij: np.ndarray, f_ji: np.ndarray) -> np.ndarray:
    s = f_ij + f_ji
    safe = np.where(s == 0, 1.0, s)
    return np.where(s == 0, 0.0, 2.0 * f_ij * f_ji / safe)


def goal_matrix(goals: list[str], scenario: str | None = None) -> np.ndarray:
    n = len(goals)
    g = np.zeros((n, n))
    for i in range(n):
        for j in range(n):
            g[i, j] = goal_compat(goals[i], goals[j], scenario)
    return g


DEFAULT_WEIGHTS = (W_M, W_I, W_G)


def score_components(offer: np.ndarray, seek: np.ndarray, interest: np.ndarray, goals: list[str],
                     scenario: str | None = None):
    """Компоненты формулы (M, I, G), каждая матрица (n,n), значения 0..1."""
    f = to_percentiles(cosine_matrix(seek, offer))  # f[i,j] = cos(seek_i, offer_j)
    inter = to_percentiles(cosine_matrix(interest, interest))
    return harmonic(f, f.T), inter, goal_matrix(goals, scenario)


def score_matrix(
    offer: np.ndarray, seek: np.ndarray, interest: np.ndarray, goals: list[str],
    weights: tuple[float, float, float] = DEFAULT_WEIGHTS,
) -> np.ndarray:
    """Полная матрица Score (n,n); Score[i,j] — оценка пары для участника i. Диагональ = 0."""
    m, inter, g = score_components(offer, seek, interest, goals)
    wm, wi, wg = weights
    s = wm * m + wi * inter + wg * g
    np.fill_diagonal(s, 0.0)
    return s


def mmr_select(
    scores: np.ndarray,
    offer_vecs: np.ndarray,
    k: int,
    lam: float = MMR_LAMBDA,
    candidate_idx: list[int] | None = None,
) -> list[int]:
    """MMR: lam*score - (1-lam)*max cos(offer кандидата, offer выбранных). Возвращает индексы без повторов."""
    idx = list(range(len(scores))) if candidate_idx is None else list(dict.fromkeys(candidate_idx))
    if not idx or k <= 0:
        return []
    cos = cosine_matrix(offer_vecs[idx], offer_vecs[idx])
    remaining = list(range(len(idx)))
    chosen: list[int] = []
    while remaining and len(chosen) < k:
        best, best_val = None, -np.inf
        for r in remaining:
            pen = max((cos[r, c] for c in chosen), default=0.0)
            val = lam * scores[idx[r]] - (1 - lam) * pen
            if val > best_val:
                best, best_val = r, val
        chosen.append(best)
        remaining.remove(best)
    return [idx[c] for c in chosen]


def recommend_detailed(
    me: int,
    offer: np.ndarray,
    seek: np.ndarray,
    interest: np.ndarray,
    goals: list[str],
    exclude: set[int] | None = None,
    k: int = 5,
    weights: tuple[float, float, float] = DEFAULT_WEIGHTS,
    scenario: str | None = None,
) -> list[tuple[int, float, tuple[float, float, float]]]:
    """(индекс, Score, (M, I, G)) топ-k кандидатов для участника me."""
    exclude = set(exclude or ()) | {me}
    m, inter, g = score_components(offer, seek, interest, goals, scenario)
    wm, wi, wg = weights
    s = wm * m + wi * inter + wg * g
    np.fill_diagonal(s, 0.0)
    cand = [j for j in range(len(goals)) if j not in exclude]
    picked = mmr_select(s[me], offer, k, candidate_idx=cand)
    return [(j, float(s[me, j]), (float(m[me, j]), float(inter[me, j]), float(g[me, j]))) for j in picked]


def recommend(
    me: int,
    offer: np.ndarray,
    seek: np.ndarray,
    interest: np.ndarray,
    goals: list[str],
    exclude: set[int] | None = None,
    k: int = 5,
    weights: tuple[float, float, float] = DEFAULT_WEIGHTS,
) -> list[tuple[int, float]]:
    """Индексы (в переданных массивах) и Score топ-k кандидатов для участника me."""
    return [(j, sc) for j, sc, _ in recommend_detailed(me, offer, seek, interest, goals, exclude, k, weights)]


# ======================================================================================
# Честный многофакторный скоринг (процент в карточке = round(100 * score)).
# Старые функции выше (перцентили, recommend/recommend_detailed) оставлены для совместимости и тестов;
# сервис использует rank_candidates ниже.
# ======================================================================================
import re  # noqa: E402
from dataclasses import dataclass, field  # noqa: E402

# Калибровка сырого косинуса -> 0..1: clip((cos - floor) / (ceil - floor), 0, 1).
# Подобрано эмпирически на парах «ищу ↔ предлагаю» и тегах интересов (см. docs/API.md):
#   hash: несвязанные тексты cos ≈ -0.05..0.04, связанные 0.15..0.50 (хеш-эмбеддер лексический).
#   e5 (multilingual-e5-small): несвязанные ≈ 0.81..0.84 (!), связанные 0.85..0.90;
#       теги интересов (passage↔passage): несвязанные ≈ 0.88, близкие 0.96..0.97.
CALIBRATION: dict[str, dict[str, tuple[float, float]]] = {
    "hash": {"mutual": (0.0, 0.45), "interest": (0.0, 0.6)},
    "e5": {"mutual": (0.80, 0.90), "interest": (0.85, 0.97)},
}


def calibrate(cos, floor: float, ceil: float):
    """Линейная калибровка косинуса в 0..1 (работает с числом и с массивом)."""
    return np.clip((np.asarray(cos, dtype=np.float64) - floor) / (ceil - floor), 0.0, 1.0)


def current_calibration() -> dict[str, tuple[float, float]]:
    from ..config import settings

    return CALIBRATION["e5" if settings.embedder.lower() == "e5" else "hash"]


# Веса «малых» факторов (относительно большой тройки, чьи веса в сумме = 1). Если у пары нет данных
# для фактора, он исключается, а оставшиеся веса нормируются на 1.
EXTRA_WEIGHTS = {"skills": 0.10, "level": 0.05, "format": 0.05, "answers": 0.05}

FACTOR_LABELS = {
    "mutual": "Взаимная польза",
    "interest": "Общие интересы",
    "goal": "Цели совпадают",
    "skills": "Навыки ↔ запрос",
    "level": "Уровень опыта",
    "format": "Формат и язык",
    "answers": "Ответы организатора",
}

GOAL_SHORT = {
    "team": "команда", "job": "работа", "hire": "найм", "cofounder": "кофаундер", "mentor": "ментор",
    "mentee": "менти", "partners": "партнёры", "networking": "нетворкинг", "investor_seek": "ищет инвестора",
    "investor": "инвестор", "other": "своя цель",
}
FORMAT_RU = {"offline": "офлайн", "online": "онлайн", "hybrid": "гибрид"}
LANG_RU = {"kk": "қазақша", "ru": "русский", "en": "English"}

LEVEL_RANK = {"student": 0, "junior": 1, "middle": 2, "senior": 3, "lead": 4, "founder": 4}

_WORD = re.compile(r"[\w#+.]+", re.UNICODE)


@dataclass
class ProfileInfo:
    """Минимум данных участника для скоринга (без векторов)."""
    goal: str = "networking"
    interests: list[str] = field(default_factory=list)
    skills: list[str] = field(default_factory=list)
    level: str | None = None
    languages: list[str] = field(default_factory=list)
    work_format: str | None = None
    answers: dict[str, str] = field(default_factory=dict)
    seek: str = ""
    role: str = ""


def _norm_set(items) -> dict[str, str]:
    """{нижний регистр: оригинал} без пустых."""
    return {s.strip().lower(): s.strip() for s in (items or []) if s and s.strip()}


def jaccard_tags(a, b) -> tuple[float, list[str]]:
    na, nb = _norm_set(a), _norm_set(b)
    if not na or not nb:
        return 0.0, []
    common = [na[k] for k in na if k in nb]
    return len(common) / len(set(na) | set(nb)), common


def _text_has(text_lower: str, tokens: set[str], skill: str) -> bool:
    s = skill.strip().lower()
    if not s:
        return False
    if re.search(r"(?<![\w#+.])" + re.escape(s) + r"(?![\w#+.])", text_lower):
        return True
    # однословный навык: совпадение по началу слова (разработчик/разработчика, python/python3)
    if " " not in s and len(s) >= 5:
        p = s[:5]
        return any(t.startswith(p) and len(t) - len(s) <= 3 for t in tokens)
    return False


def _skills_hit(skills: list[str], seek_text: str, tags) -> list[str]:
    text = (seek_text or "").lower() + " " + " ".join(t.lower() for t in (tags or []))
    tokens = set(_WORD.findall(text))
    return [s for s in skills if _text_has(text, tokens, s)]


def skills_factor(a: ProfileInfo, b: ProfileInfo) -> tuple[float, str] | None:
    """Навыки B в запросе/тегах A и навыки A в запросе/тегах B. Среднее по доступным направлениям."""
    parts, details = [], []
    for src, dst, who in ((b, a, "нужно вам"), (a, b, "нужно им")):
        if not src.skills:
            continue
        hit = _skills_hit(src.skills, dst.seek, dst.interests)
        parts.append(min(1.0, len(hit) / min(len(src.skills), 2)))
        if hit:
            details.append(", ".join(hit[:3]) + f" — {who}")
    if not parts:
        return None
    return sum(parts) / len(parts), "; ".join(details) if details else "Навыки не пересеклись с запросом"


def level_factor(a: ProfileInfo, b: ProfileInfo) -> tuple[float, str] | None:
    """Совместимость уровней опыта с учётом целей. None = данных нет или уровень не важен."""
    if a.level not in LEVEL_RANK or b.level not in LEVEL_RANK:
        return None
    pair = {a.goal, b.goal}
    if pair & {"investor", "investor_seek"} or pair == {"job", "hire"}:
        return None  # у нанимающего/инвестора уровень любой
    ra, rb = LEVEL_RANK[a.level], LEVEL_RANK[b.level]
    gap = abs(ra - rb)
    arrow = f"{a.level} ↔ {b.level}"
    if pair == {"mentor", "mentee"}:
        mentor_rank, mentee_rank = (ra, rb) if a.goal == "mentor" else (rb, ra)
        d = mentor_rank - mentee_rank
        score = 1.0 if d >= 2 else 0.7 if d == 1 else 0.3 if d == 0 else 0.1
        return score, f"{arrow} (менторство)"
    if a.goal in ("team", "cofounder", "partners") and b.goal in ("team", "cofounder", "partners"):
        score = {0: 1.0, 1: 0.75, 2: 0.4}.get(gap, 0.15)
        return score, f"{arrow} ({'близкий уровень' if gap <= 1 else 'разный уровень'})"
    return max(0.4, 1.0 - 0.15 * gap), arrow


def format_factor(a: ProfileInfo, b: ProfileInfo) -> tuple[float, str] | None:
    """Формат работы и общий язык. Среднее по доступным частям."""
    parts, details = [], []
    if a.work_format and b.work_format:
        if a.work_format == b.work_format:
            parts.append(1.0)
            details.append(FORMAT_RU.get(a.work_format, a.work_format))
        elif "hybrid" in (a.work_format, b.work_format):
            parts.append(0.7)
            details.append("формат подходит (гибрид)")
        else:
            parts.append(0.0)
            details.append("форматы разные")
    la, lb = {x.lower() for x in a.languages}, {x.lower() for x in b.languages}
    if la and lb:
        common = [x for x in a.languages if x.lower() in lb]
        parts.append(1.0 if common else 0.0)
        details.append(", ".join(LANG_RU.get(x.lower(), x) for x in common[:3]) if common else "нет общего языка")
    if not parts:
        return None
    detail = ("Оба: " + ", ".join(details)) if all(p == 1.0 for p in parts) else "; ".join(details)
    return sum(parts) / len(parts), detail


def answers_factor(a: ProfileInfo, b: ProfileInfo, select_fields: dict[str, str] | None) -> tuple[float, str] | None:
    """Доля одинаковых ответов на select-поля организатора (оба ответили)."""
    if not select_fields:
        return None
    same, total = [], 0
    for fid, label in select_fields.items():
        x, y = (a.answers.get(fid) or "").strip().lower(), (b.answers.get(fid) or "").strip().lower()
        if x and y:
            total += 1
            if x == y:
                same.append(label)
    if not total:
        return None
    return len(same) / total, ("Совпали: " + ", ".join(same)) if same else "Ответы разные"


@dataclass
class Candidate:
    index: int
    score: float
    factors: list[dict]
    breakdown: tuple[float, float, float]  # (mutual, interest, goal) — для обратной совместимости


def _base_weights(weights) -> tuple[float, float, float]:
    s = sum(weights)
    return tuple(w / s for w in weights) if s > 0 else (1 / 3, 1 / 3, 1 / 3)  # type: ignore[return-value]


def combine(factors: dict[str, tuple[float, str | None]], weights: tuple[float, float, float]) -> tuple[float, list[dict]]:
    """Взвешенная сумма только присутствующих факторов; веса нормируются на 1.
    factors: key -> (score 0..1, detail). Возвращает (score, список факторов для ответа API)."""
    wm, wi, wg = _base_weights(weights)
    raw = {"mutual": wm, "interest": wi, "goal": wg, **EXTRA_WEIGHTS}
    present = [k for k in FACTOR_LABELS if k in factors]
    total = sum(raw[k] for k in present)
    if total <= 0:  # все присутствующие факторы с нулевым весом — делим поровну
        norm = {k: 1.0 / len(present) for k in present}
    else:
        norm = {k: raw[k] / total for k in present}
    score = sum(norm[k] * factors[k][0] for k in present)
    out = [{"key": k, "label": FACTOR_LABELS[k], "score": round(float(factors[k][0]), 4),
            "weight": round(float(norm[k]), 4), "detail": factors[k][1]} for k in present]
    return float(max(0.0, min(1.0, score))), out


def pair_factors(i: int, j: int, profiles: list[ProfileInfo], mutual_ij: float, mutual_ji: float, interest_cos: float,
                 cal: dict[str, tuple[float, float]], scenario: str | None,
                 select_fields: dict[str, str] | None) -> dict[str, tuple[float, str | None]]:
    a, b = profiles[i], profiles[j]
    out: dict[str, tuple[float, str | None]] = {}
    out["mutual"] = (float(np.sqrt(mutual_ij * mutual_ji)),
                     f"Вам подходит {round(100 * mutual_ij)}% · вы им {round(100 * mutual_ji)}%")
    cos_i = float(calibrate(interest_cos, *cal["interest"]))
    jac, common = jaccard_tags(a.interests, b.interests)
    if a.interests and b.interests:
        out["interest"] = (0.5 * jac + 0.5 * cos_i, ("Общие: " + ", ".join(common[:4])) if common else "Темы похожи по смыслу" if cos_i >= 0.5 else None)
    out["goal"] = (goal_compat(a.goal, b.goal, scenario), f"{GOAL_SHORT.get(a.goal, a.goal)} ↔ {GOAL_SHORT.get(b.goal, b.goal)}")
    for key, res in (("skills", skills_factor(a, b)), ("level", level_factor(a, b)), ("format", format_factor(a, b)),
                     ("answers", answers_factor(a, b, select_fields))):
        if res is not None:
            out[key] = res
    return out


def rank_candidates(
    me: int,
    offer: np.ndarray,
    seek: np.ndarray,
    interest: np.ndarray,
    profiles: list[ProfileInfo],
    exclude: set[int] | None = None,
    k: int = 5,
    weights: tuple[float, float, float] = DEFAULT_WEIGHTS,
    scenario: str | None = None,
    select_fields: dict[str, str] | None = None,
    cal: dict[str, tuple[float, float]] | None = None,
) -> list[Candidate]:
    """Топ-k кандидатов для me: честный взвешенный score + разбор по факторам; отбор через MMR."""
    cal = cal or current_calibration()
    n = len(profiles)
    exclude = set(exclude or ()) | {me}
    cand = [j for j in range(n) if j not in exclude]
    if not cand:
        return []
    f_row = calibrate(cosine_matrix(seek[me : me + 1], offer)[0], *cal["mutual"])      # me ищет → j предлагает
    f_col = calibrate(cosine_matrix(offer[me : me + 1], seek)[0], *cal["mutual"])      # j ищет → me предлагает
    i_row = cosine_matrix(interest[me : me + 1], interest)[0]
    scores = np.zeros(n)
    facs: dict[int, dict] = {}
    for j in cand:
        f = pair_factors(me, j, profiles, float(f_row[j]), float(f_col[j]), float(i_row[j]), cal, scenario, select_fields)
        scores[j], _ = combine(f, weights)
        facs[j] = f
    picked = mmr_select(scores, offer, k, candidate_idx=cand)
    out = []
    for j in picked:
        sc, factors = combine(facs[j], weights)
        mut = facs[j]["mutual"][0]
        inter = facs[j]["interest"][0] if "interest" in facs[j] else float(calibrate(i_row[j], *cal["interest"]))
        out.append(Candidate(j, sc, factors, (float(mut), float(inter), float(facs[j]["goal"][0]))))
    return out
