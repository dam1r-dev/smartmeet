import numpy as np

from app.matching import scoring as sc
from app.matching.embedder import HashEmbedder


def test_harmonic_penalizes_one_sided():
    a = np.array([[0.9]])
    b = np.array([[0.1]])
    h = sc.harmonic(a, b)[0, 0]
    assert h < (0.9 + 0.1) / 2
    assert h == 2 * 0.9 * 0.1 / 1.0
    assert sc.harmonic(np.array([[0.0]]), np.array([[0.0]]))[0, 0] == 0.0


def test_percentiles_range_and_order():
    rng = np.random.default_rng(0)
    cos = rng.uniform(-0.2, 0.9, size=(6, 6))
    p = sc.to_percentiles(cos)
    assert np.all(np.diag(p) == 0)
    mask = ~np.eye(6, dtype=bool)
    vals = p[mask]
    assert vals.min() == 0.0 and vals.max() == 1.0
    # порядок сохраняется
    assert np.array_equal(np.argsort(cos[mask]), np.argsort(vals))


def test_percentiles_small_event_fallback():
    cos = np.array([[1.0, 0.5], [0.5, 1.0]])
    p = sc.to_percentiles(cos)
    assert p[0, 1] == 0.75 and p[1, 0] == 0.75
    cos3 = np.array([[1, 0.2, -1.0], [0.2, 1, 0.0], [-1.0, 0.0, 1]])
    p3 = sc.to_percentiles(cos3)  # 2 других -> (cos+1)/2
    assert p3[0, 2] == 0.0 and p3[0, 1] == 0.6


def test_goal_compat():
    assert sc.goal_compat("team", "team") == 1.0
    assert sc.goal_compat("job", "hire") == 1.0 and sc.goal_compat("hire", "job") == 1.0
    assert sc.goal_compat("mentee", "mentor") == 1.0
    assert sc.goal_compat("partners", "partners") == 0.8
    assert sc.goal_compat("networking", "job") == 0.5 and sc.goal_compat("team", "networking") == 0.5
    assert sc.goal_compat("team", "hire") == 0.3
    assert sc.goal_compat("job", "job") == 0.3


def _mk(n=8, seed=1):
    rng = np.random.default_rng(seed)
    f = lambda: (lambda x: x / np.linalg.norm(x, axis=1, keepdims=True))(rng.normal(size=(n, 16)))
    return f(), f(), f(), ["team"] * n


def test_score_in_range_and_diag_zero():
    o, s, i, g = _mk()
    m = sc.score_matrix(o, s, i, g)
    assert np.all(np.diag(m) == 0)
    assert m.max() <= 1.0 + 1e-9 and m.min() >= 0.0


def test_mmr_no_duplicates_and_excludes_self():
    o, s, i, g = _mk(10)
    res = sc.recommend(3, o, s, i, g, exclude={4, 5}, k=20)
    idxs = [j for j, _ in res]
    assert len(idxs) == len(set(idxs))
    assert 3 not in idxs and 4 not in idxs and 5 not in idxs
    assert len(idxs) == 7  # 10 - себя - 2 исключённых


def test_mmr_diversifies_near_duplicates():
    offers = np.array([[1, 0, 0], [1, 0.001, 0], [0, 1, 0], [0, 0, 1]], dtype=float)
    scores = np.array([0.9, 0.89, 0.7, 0.1])
    picked = sc.mmr_select(scores, offers, 2)
    assert picked[0] == 0
    assert picked[1] == 2  # не почти-дубликат 1
    assert sc.mmr_select(scores, offers, 0) == []


def test_recommend_prefers_mutual_fit():
    e = HashEmbedder()
    offers = ["React frontend интерфейсы", "ML модели нейросети данные", "бухгалтерия налоги отчётность"]
    seeks = ["нужен ML инженер модели данные", "нужен фронтенд разработчик React интерфейсы", "нужен юрист"]
    o = e.embed(offers, "passage")
    s = e.embed(seeks, "query")
    i = e.embed(["AI", "AI", "налоги"], "passage")
    res = sc.recommend(0, o, s, i, ["team", "team", "team"], k=2)
    assert res[0][0] == 1


def test_hash_embedder_properties():
    e = HashEmbedder()
    v = e.embed(["Нужен фронтенд-разработчик", "нужен фронтенд разработчика", "кулинарные рецепты борща"], "query")
    assert v.shape == (3, 384)
    assert np.allclose(np.linalg.norm(v, axis=1), 1, atol=1e-5)
    assert v[0] @ v[1] > v[0] @ v[2]
    assert np.array_equal(v, e.embed(["Нужен фронтенд-разработчик", "нужен фронтенд разработчика", "кулинарные рецепты борща"], "query"))
    assert e.embed([""], "query").shape == (1, 384)


def test_explainer_no_contacts_and_truncates():
    from app.matching.explain import TemplateExplainer

    me = {"name": "A", "role": "", "offer": "x" * 300, "seek": "y" * 300, "interests": ["AI"], "goal": "team"}
    other = {"name": "B", "role": "", "offer": "z" * 300, "seek": "w" * 300, "interests": ["ai"], "goal": "team", "contacts": {"telegram": "@secret"}}
    reason, ice = TemplateExplainer().explain(me, other)
    assert "@secret" not in reason + ice
    assert len(reason) < 500 and "AI" in reason or "ai" in reason
