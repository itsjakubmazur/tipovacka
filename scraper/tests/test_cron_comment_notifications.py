"""send_comment_notifications tells everyone about new messages in the shared
kecárna: one push per person per tick, never about their own lines, and a
mention or a reply is named as such."""

from contextlib import contextmanager
from datetime import datetime, timezone

import cron

NOW = datetime(2027, 1, 10, 10, 5, tzinfo=timezone.utc)


@contextmanager
def _fake_log_run(mode, event_id=None):
    yield


class FakeDB:
    def __init__(self, new, older=(), muted=()):
        self.new = new
        self.older = list(older)
        self.muted = muted
        self.updates = []

    def select(self, table, params):
        if table == "event_comments":
            return self.new if "notified_at" in params else self.older + self.new
        if table == "profiles":
            return [
                {"id": u, "nickname": u.capitalize(), "notify_comments": u not in self.muted}
                for u in ("alice", "bob", "cyril")
            ]
        assert table == "push_subscriptions"
        return [{"id": f"sub-{u}", "user_id": u} for u in ("alice", "bob", "cyril")]

    def update(self, table, values, filters):
        self.updates.append((table, values, filters))


def _message(id, author, body="", **extra):
    return {"id": id, "user_id": author, "body": body, "gif_url": None, "reply_to": None, "mentions": [], **extra}


def _run(monkeypatch, db):
    sent, logged = {}, []
    monkeypatch.setattr(cron, "log_run", _fake_log_run)
    monkeypatch.setattr(cron, "log_push", lambda _db, **kw: logged.append(kw))

    def fake_send(_db, sub, title, body, url, badge=None, tag=None):
        assert url == "/kecarna" and tag == "kecarna"
        assert sub["user_id"] not in sent, "one push per person"
        sent[sub["user_id"]] = (title, body)

    monkeypatch.setattr(cron, "send_to_subscription", fake_send)
    cron.send_comment_notifications(db, NOW)
    return sent, logged


def test_every_message_reaches_everyone_but_its_author(monkeypatch):
    db = FakeDB([_message("c1", "alice", "gg")])
    sent, logged = _run(monkeypatch, db)
    assert sent == {"bob": ("Alice v kecárně", "gg"), "cyril": ("Alice v kecárně", "gg")}
    assert logged[0]["recipients"] == 2
    assert db.updates[0][2] == {"id": "in.(c1)"}


def test_several_messages_become_one_push(monkeypatch):
    sent, _ = _run(monkeypatch, FakeDB([_message("c1", "alice", "one"), _message("c2", "bob", "two")]))
    assert sent["cyril"] == ("Nové zprávy v kecárně: 2", "Bob: two")
    # the authors only hear about each other
    assert sent["alice"] == ("Bob v kecárně", "two")
    assert sent["bob"] == ("Alice v kecárně", "one")


def test_mention_and_reply_are_named_and_not_buried(monkeypatch):
    db = FakeDB(
        [
            _message("c1", "alice", "@Bob co ty na to", mentions=["bob"]),
            _message("c2", "alice", "", gif_url="https://media.giphy.com/x.gif", reply_to="old"),
            _message("c3", "alice", "a nic"),
        ],
        older=[_message("old", "cyril", "tipuju Narkuna")],
    )
    sent, _ = _run(monkeypatch, db)
    assert sent["bob"] == ("Alice tě zmínil/a v kecárně", "@Bob co ty na to (celkem nových zpráv: 3)")
    assert sent["cyril"][0] == "Alice ti odpověděl/a v kecárně"
    assert sent["cyril"][1].startswith("GIF")


def test_topic_from_the_app_goes_to_everyone(monkeypatch):
    sent, _ = _run(monkeypatch, FakeDB([_message("c1", None, "Souboje jsou vylosované.")]))
    assert set(sent) == {"alice", "bob", "cyril"}
    assert sent["alice"] == ("Kecárna", "Souboje jsou vylosované.")


def test_switched_off_in_profile_means_silence(monkeypatch):
    sent, _ = _run(monkeypatch, FakeDB([_message("c1", "alice", "gg", mentions=["bob"])], muted={"bob"}))
    assert set(sent) == {"cyril"}


def test_nothing_new_is_a_noop(monkeypatch):
    db = FakeDB([])
    sent, logged = _run(monkeypatch, db)
    assert (sent, logged, db.updates) == ({}, [], [])


def test_a_new_poll_has_its_own_push_and_is_not_buried(monkeypatch):
    poll = _message("c1", None, "Nová anketa: Kde budeme koukat?", topic_key="poll:1")
    sent, _ = _run(monkeypatch, FakeDB([poll, _message("c2", "alice", "@Bob hlasuj", mentions=["bob"])]))
    assert set(sent) == {"alice", "bob", "cyril"}
    assert set(sent.values()) == {("📊 V kecárně je nová anketa, koukni na to", "Kde budeme koukat?")}
