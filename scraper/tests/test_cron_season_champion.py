"""The season champion announcement: when it fires, that it fires once, and
who gets which message."""

from contextlib import contextmanager
from datetime import datetime, timezone

import pytest

import cron

LAST = {"id": "e100", "status": "completed", "event_date": "2026-12-29T17:00:00+00:00"}
NEXT_YEAR = {"id": "e101", "status": "draft", "event_date": "2027-02-06T17:00:00+00:00"}
DUE = datetime(2026, 12, 30, 14, 0, tzinfo=timezone.utc)  # 15:00 Prague


class FakeDB:
    def __init__(self, events=(LAST, NEXT_YEAR)):
        self.tables = {
            "events": list(events),
            "season_notifications": [],
            "season_leaderboard": [
                {"user_id": "u1", "nickname": "Anna", "points": 90},
                {"user_id": "u2", "nickname": "Bob", "points": 80},
            ],
            "push_subscriptions": [{"user_id": u} for u in ("u1", "u2", "u2", "u3")],
        }
        self.params = {}

    def select(self, table, params):
        self.params[table] = params
        return self.tables[table]

    def insert(self, table, rows):
        self.tables.setdefault(table, []).extend(rows)


@pytest.fixture
def sent(monkeypatch):
    @contextmanager
    def fake_log_run(mode, event_id=None):
        yield

    out = {}
    monkeypatch.setattr(cron, "log_run", fake_log_run)
    monkeypatch.setattr(
        cron, "send_to_user", lambda db, uid, title, body, url: out.update({uid: (title, body, url)})
    )
    return out


def test_personalized_messages(sent):
    db = FakeDB()
    cron.send_season_champion_notifications(db, DUE)

    assert sent["u1"][0] == "🏆 Sezóna 2026 je tvoje!"
    assert sent["u2"][0] == "🏆 Sezónu 2026 vyhrává Anna"
    assert "2. z 2 (80 b.)" in sent["u2"][1]
    assert sent["u2"][2] == "/wrapped?season=2026"
    assert sent["u3"][2] == "/leaderboard?view=season&eventId=e100"
    assert "fights_correct_winner.desc" in db.params["season_leaderboard"]["order"]


def test_fires_once(sent):
    db = FakeDB()
    cron.send_season_champion_notifications(db, DUE)
    sent.clear()
    cron.send_season_champion_notifications(db, DUE)
    assert sent == {}


def test_one_failed_send_does_not_stop_the_rest(sent, monkeypatch):
    reached = []

    def flaky(db, uid, *message):
        reached.append(uid)
        raise ConnectionError("boom")

    monkeypatch.setattr(cron, "send_to_user", flaky)
    cron.send_season_champion_notifications(FakeDB(), DUE)
    assert sorted(reached) == ["u1", "u2", "u3"]


@pytest.mark.parametrize(
    "now",
    [
        datetime(2026, 12, 30, 13, 55, tzinfo=timezone.utc),  # 14:55
        datetime(2026, 12, 30, 21, 0, tzinfo=timezone.utc),  # 22:00
        datetime(2027, 1, 10, 14, 0, tzinfo=timezone.utc),  # too late
    ],
)
def test_outside_the_window(sent, now):
    cron.send_season_champion_notifications(FakeDB(), now)
    assert sent == {}


def test_late_cron_after_new_year_still_announces_the_old_season(sent):
    cron.send_season_champion_notifications(
        FakeDB(), datetime(2027, 1, 2, 9, 0, tzinfo=timezone.utc)
    )
    assert "2026" in sent["u1"][0]


@pytest.mark.parametrize(
    "events",
    [
        [{**LAST, "status": "locked"}],
        [LAST, {"id": "x", "status": "draft", "event_date": "2026-12-31T17:00:00+00:00"}],
    ],
)
def test_unfinished_season_stays_quiet(sent, events):
    cron.send_season_champion_notifications(FakeDB(events), DUE)
    assert sent == {}


def test_mid_year_break_is_not_the_end(sent):
    june = {"id": "j", "status": "completed", "event_date": "2026-06-20T17:00:00+00:00"}
    cron.send_season_champion_notifications(
        FakeDB([june]), datetime(2026, 6, 21, 14, 0, tzinfo=timezone.utc)
    )
    assert sent == {}
