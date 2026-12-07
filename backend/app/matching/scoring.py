"""Чистые функции мэтчинга на numpy (PLAN.md, раздел 3)."""
from __future__ import annotations

import numpy as np

W_M, W_I, W_G = 0.55, 0.20, 0.25
MMR_LAMBDA = 0.7
MIN_OTHERS_FOR_PERCENTILE = 3

# (goal_i, goal_j) -> совместимость. "networking" с любым = 0.5, остальное 0.3.
GOAL_COMPAT: dict[tuple[str, str], float] = {
    ("team", "team"): 1.0,
    ("job", "hire"): 1.0,
    ("hire", "job"): 1.0,
    ("cofounder", "cofounder"): 1.0,
    ("mentee", "mentor"): 1.0,
    ("mentor", "mentee"): 1.0,
    ("partners", "partners"): 0.8,
}
GOAL_NETWORKING = 0.5
GOAL_DEFAULT = 0.3


def goal_compat(gi: str, gj: str) -> float:
    if (gi, gj) in GOAL_COMPAT:
        return GOAL_COMPAT[(gi, gj)]
    if gi == "networking" or gj == "networking":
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


def goal_matrix(goals: list[str]) -> np.ndarray:
    n = len(goals)
    g = np.zeros((n, n))
    for i in range(n):
        for j in range(n):
            g[i, j] = goal_compat(goals[i], goals[j])
    return g


def score_matrix(offer: np.ndarray, seek: np.ndarray, interest: np.ndarray, goals: list[str]) -> np.ndarray:
    """Полная матрица Score (n,n); Score[i,j] — оценка пары для участника i. Диагональ = 0."""
    f = to_percentiles(cosine_matrix(seek, offer))  # f[i,j] = cos(seek_i, offer_j)
    inter = to_percentiles(cosine_matrix(interest, interest))
    m = harmonic(f, f.T)
    s = W_M * m + W_I * inter + W_G * goal_matrix(goals)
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


def recommend(
    me: int,
    offer: np.ndarray,
    seek: np.ndarray,
    interest: np.ndarray,
    goals: list[str],
    exclude: set[int] | None = None,
    k: int = 5,
) -> list[tuple[int, float]]:
    """Индексы (в переданных массивах) и Score топ-k кандидатов для участника me."""
    exclude = set(exclude or ()) | {me}
    s = score_matrix(offer, seek, interest, goals)
    cand = [j for j in range(len(goals)) if j not in exclude]
    picked = mmr_select(s[me], offer, k, candidate_idx=cand)
    return [(j, float(s[me, j])) for j in picked]
