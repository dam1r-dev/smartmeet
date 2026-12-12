from app.matching import scoring as sc
from app.matching.explain import TemplateExplainer
from tests.test_api import join, profile


def _event(client, slug):
    r = client.post("/events", json={"name": "E", "slug": slug})
    assert r.status_code == 201
    return {"X-Admin-Token": r.json()["admin_token"]}


def test_goal_other_requires_text(client):
    _event(client, "go")
    assert client.post("/events/go/participants", json=profile(goal="other")).status_code == 422
    assert client.post("/events/go/participants", json=profile(goal="other", goal_text="   ")).status_code == 422
    r = client.post("/events/go/participants", json=profile(goal="other", goal_text="  Найти соавтора  "))
    assert r.status_code == 201, r.text
    assert r.json()["participant"]["goal_text"] == "Найти соавтора"
    h = {"X-Participant-Token": r.json()["token"]}
    assert client.get("/me", headers=h).json()["participant"]["goal_text"] == "Найти соавтора"
    # смена цели очищает текст
    assert client.put("/me", json=profile(goal="job", goal_text="лишнее"), headers=h).status_code == 200
    assert client.get("/me", headers=h).json()["participant"]["goal_text"] is None
    assert client.put("/me", json=profile(goal="other"), headers=h).status_code == 422
    assert client.put("/me", json=profile(goal="other", goal_text="x" * 81), headers=h).status_code == 422


def test_goal_text_in_recommendations(client):
    _event(client, "gr")
    client.post("/events/gr/participants", json=profile("Аня", goal="other", goal_text="Ищу ко-автора книги"))
    _, h = join(client, "gr", name="Борис")
    join(client, "gr", name="Вика")
    recs = client.get("/recommendations?limit=5", headers=h).json()
    anya = next(r for r in recs if r["participant"]["name"] == "Аня")
    assert anya["participant"]["goal_text"] == "Ищу ко-автора книги"
    assert "Ищу ко-автора книги" in anya["reason"]
    assert all(r["participant"]["goal_text"] is None for r in recs if r["participant"]["name"] != "Аня")


def test_new_goals_accepted_and_event_allowlist(client):
    adm = _event(client, "gn")
    assert client.post("/events/gn/participants", json=profile(goal="investor_seek")).status_code == 201
    assert client.post("/events/gn/participants", json=profile(goal="investor")).status_code == 201
    assert "investor_seek" in client.get("/events/gn").json()["config"]["goals"]
    client.put("/events/gn", json={"config": {"scenario": "conference", "goals": ["team"]}}, headers=adm)
    assert client.post("/events/gn/participants", json=profile(goal="investor")).status_code == 422


def test_investor_scoring():
    assert sc.goal_compat("investor_seek", "investor") == 1.0 == sc.goal_compat("investor", "investor_seek")
    assert sc.goal_compat("investor_seek", "investor") > sc.goal_compat("investor_seek", "job")
    assert sc.goal_compat("investor_seek", "cofounder") == 0.5
    assert sc.goal_compat("investor", "hire") == 0.4
    assert sc.goal_compat("other", "job") == sc.goal_compat("job", "other") == sc.GOAL_NETWORKING
    for scn in ("hackathon", "jobfair"):
        assert sc.goal_compat("investor_seek", "investor", scn) > sc.goal_compat("investor_seek", "job", scn)


def test_explain_texts():
    ex = TemplateExplainer()
    me = {"name": "Я", "seek": "x", "offer": "y", "interests": []}
    base = {"name": "Он", "offer": "o", "seek": "s", "interests": []}
    assert "ищет инвестора" in ex.explain(me, {**base, "goal": "investor_seek"})[0]
    assert "инвестирует в стартапы" in ex.explain(me, {**base, "goal": "investor"})[0]
    assert "цель: Мечтать" in ex.explain(me, {**base, "goal": "other", "goal_text": "Мечтать"})[0]
    ex.explain(me, {**base, "goal": "other", "goal_text": None})


def test_select_allow_other(client):
    adm = _event(client, "so")
    f = {"id": "track", "label": "Трек", "type": "select", "options": ["AI", "Web"], "required": True}
    assert client.put("/events/so", json={"config": {"scenario": "conference", "fields": [f]}}, headers=adm).status_code == 200
    assert client.get("/events/so").json()["config"]["fields"][0]["allow_other"] is True
    r = client.post("/events/so/participants", json=profile(answers={"track": "Квантовые вычисления"}))
    assert r.status_code == 201, r.text
    assert r.json()["participant"]["answers"] == {"track": "Квантовые вычисления"}
    assert client.post("/events/so/participants", json=profile(answers={"track": "x" * 81})).status_code == 422
    f["allow_other"] = False
    assert client.put("/events/so", json={"config": {"scenario": "conference", "fields": [f]}}, headers=adm).status_code == 200
    assert client.post("/events/so/participants", json=profile(answers={"track": "Квантовые вычисления"})).status_code == 422
    assert client.post("/events/so/participants", json=profile(answers={"track": "AI"})).status_code == 201
