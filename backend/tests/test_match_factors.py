"""Честный многофакторный процент: исключение факторов, перенормировка, двусторонняя польза, уровни."""
import numpy as np

from app.matching import scoring as sc
from app.matching.embedder import HashEmbedder
from app.matching.scoring import ProfileInfo, combine, rank_candidates

E = HashEmbedder()
CAL = sc.CALIBRATION["hash"]


def _rank(profiles, offers, seeks, interests, me=0, **kw):
    o = E.embed(offers, "passage")
    s = E.embed(seeks, "query")
    i = E.embed(interests, "passage")
    return rank_candidates(me, o, s, i, profiles, k=len(profiles), cal=CAL, **kw)


def test_combine_excludes_missing_and_renormalizes():
    f = {"mutual": (0.8, None), "goal": (0.4, None)}  # интересов и малых факторов нет
    score, out = combine(f, (0.5, 0.25, 0.25))
    assert {x["key"] for x in out} == {"mutual", "goal"}
    assert abs(sum(x["weight"] for x in out) - 1) < 1e-3
    assert abs(score - (0.5 * 0.8 + 0.25 * 0.4) / 0.75) < 1e-3
    # с малыми факторами сумма весов тоже 1, и база даёт 80%+ веса
    f2 = {**f, "interest": (1.0, None), "skills": (1.0, None), "level": (1.0, None), "format": (1.0, None), "answers": (1.0, None)}
    _, out2 = combine(f2, (0.5, 0.25, 0.25))
    assert abs(sum(x["weight"] for x in out2) - 1) < 1e-3
    assert {x["key"]: x["weight"] for x in out2}["skills"] < 0.1


def test_combine_all_zero_weights_falls_back():
    score, out = combine({"mutual": (0.6, None), "goal": (0.2, None)}, (0, 1, 0))  # интерес важен, но данных нет
    assert abs(score - 0.4) < 1e-6 and len(out) == 2


def test_old_profile_not_punished_and_deterministic():
    profs = [ProfileInfo(goal="team"), ProfileInfo(goal="team")]
    a = _rank(profs, ["React frontend", "React frontend"], ["нужен React frontend"] * 2, ["AI", "AI"])
    b = _rank(profs, ["React frontend", "React frontend"], ["нужен React frontend"] * 2, ["AI", "AI"])
    assert a[0].score == b[0].score and 0 <= a[0].score <= 1
    assert {f["key"] for f in a[0].factors} == {"mutual", "goal"}  # нет данных -> только 2 фактора


def test_two_way_mutual_benefit():
    # j=1: взаимно (я ищу ML, он даёт ML; он ищет React, я даю React); j=2: только я ему нужен? нет — он мне нужен, но не наоборот
    offers = ["React frontend интерфейсы", "ML модели нейросети данные", "ML модели нейросети данные"]
    seeks = ["нужен ML инженер модели данные", "нужен фронтенд React интерфейсы", "нужен повар кулинария рецепты"]
    profs = [ProfileInfo(goal="team") for _ in range(3)]
    res = {c.index: c for c in _rank(profs, offers, seeks, ["x", "x", "x"])}
    assert res[1].score > res[2].score
    m1 = [f for f in res[1].factors if f["key"] == "mutual"][0]["score"]
    m2 = [f for f in res[2].factors if f["key"] == "mutual"][0]["score"]
    assert m1 > m2 + 0.2  # односторонний мэтч заметно ниже


def test_identical_interests_beat_disjoint():
    profs = [ProfileInfo(goal="team", interests=["AI", "EdTech"]), ProfileInfo(goal="team", interests=["AI", "EdTech"]),
             ProfileInfo(goal="team", interests=["Cooking", "Cinema"])]
    texts = ["разработка продуктов"] * 3
    res = {c.index: c for c in _rank(profs, texts, texts, ["AI, EdTech", "AI, EdTech", "Cooking, Cinema"])}
    assert res[1].score > res[2].score
    d = [f for f in res[1].factors if f["key"] == "interest"][0]
    assert d["detail"].startswith("Общие:") and "AI" in d["detail"]


def test_percent_bounded():
    profs = [ProfileInfo(goal="team", level="middle", skills=["Python"], languages=["ru"], work_format="offline",
                         interests=["AI"], seek="ищу Python") for _ in range(3)]
    t = ["Python разработка AI"] * 3
    for c in _rank(profs, t, t, ["AI"] * 3):
        assert 0 <= round(100 * c.score) <= 100


def test_level_mentor_gap_rule():
    mentee = ProfileInfo(goal="mentee", level="junior")
    big = sc.level_factor(mentee, ProfileInfo(goal="mentor", level="senior"))[0]
    small = sc.level_factor(mentee, ProfileInfo(goal="mentor", level="middle"))[0]
    same = sc.level_factor(mentee, ProfileInfo(goal="mentor", level="junior"))[0]
    below = sc.level_factor(ProfileInfo(goal="mentee", level="senior"), ProfileInfo(goal="mentor", level="junior"))[0]
    assert big > small > same > below
    assert "менторство" in sc.level_factor(mentee, ProfileInfo(goal="mentor", level="senior"))[1]


def test_level_team_prefers_similar_and_hire_ignored():
    t = lambda lv: ProfileInfo(goal="team", level=lv)
    assert sc.level_factor(t("middle"), t("middle"))[0] > sc.level_factor(t("middle"), t("senior"))[0] > sc.level_factor(t("student"), t("lead"))[0]
    assert sc.level_factor(ProfileInfo(goal="job", level="junior"), ProfileInfo(goal="hire", level="lead")) is None
    assert sc.level_factor(ProfileInfo(goal="team"), t("middle")) is None  # нет уровня -> исключён


def test_skills_vs_seek_and_format_language():
    a = ProfileInfo(goal="team", seek="Ищу Python разработчика для бэкенда", skills=["Figma"])
    b = ProfileInfo(goal="team", skills=["Python", "SQL"], seek="нужен дизайнер")
    s, d = sc.skills_factor(a, b)
    assert s == 0.25 and "Python" in d  # Python: 1 из min(2, n) = 0.5 в одну сторону, 0 в другую
    assert sc.skills_factor(ProfileInfo(), ProfileInfo()) is None
    fa = ProfileInfo(languages=["ru", "en"], work_format="offline")
    fb = ProfileInfo(languages=["ru"], work_format="offline")
    s, d = sc.format_factor(fa, fb)
    assert s == 1.0 and "офлайн" in d and "русский" in d
    s2, _ = sc.format_factor(fa, ProfileInfo(languages=["kk"], work_format="online"))
    assert s2 == 0.0
    assert sc.format_factor(ProfileInfo(), fb) is None


def test_answers_factor():
    a, b = ProfileInfo(answers={"track": "AI"}), ProfileInfo(answers={"track": "ai"})
    assert sc.answers_factor(a, b, {"track": "Трек"})[0] == 1.0
    assert sc.answers_factor(a, ProfileInfo(answers={"track": "Open"}), {"track": "Трек"})[0] == 0.0
    assert sc.answers_factor(a, ProfileInfo(), {"track": "Трек"}) is None
    assert sc.answers_factor(a, b, None) is None


def test_calibration():
    assert sc.calibrate(0.83, 0.80, 0.90) < 0.4 and sc.calibrate(0.95, 0.80, 0.90) == 1.0 and sc.calibrate(0.5, 0.8, 0.9) == 0.0
