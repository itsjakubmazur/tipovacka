"""How often a card is re-read: every 3h, every 30 min once weigh-ins start."""

from contextlib import contextmanager
from datetime import datetime, timedelta, timezone

import pytest

import cron

# Gala Saturday 2027-02-06 18:00 Prague; weigh-in Friday from 9:00 (08:00 UTC).
GALA = "2027-02-06T17:00:00+00:00"
WEIGH_IN = datetime(2027, 2, 5, 8, 0, tzinfo=timezone.utc)


class FakeDB:
    def __init__(self, checked_at):
        self.event = {
            "id": "e1",
            "number": 101,
            "name": "OKTAGON 101",
            "event_date": GALA,
            "lock_at": GALA,
            "status": "upcoming",
            "card_checked_at": checked_at and checked_at.isoformat(),
        }

    def select(self, table, params):
        return {"events": [self.event], "fights": [{"id": "f1"}]}[table]

    def update(self, table, values, filters):
        pass


@pytest.mark.parametrize(
    "now,minutes_since_check,expected",
    [
        (WEIGH_IN - timedelta(minutes=5), 60, False),
        (WEIGH_IN - timedelta(minutes=5), 180, True),
        (WEIGH_IN, 30, True),
        (WEIGH_IN, 25, False),
        (WEIGH_IN + timedelta(hours=30), 30, True),  # gala day, before lock
        (WEIGH_IN + timedelta(hours=34), 300, False),  # locked
        (WEIGH_IN - timedelta(days=5), None, True),  # never checked
    ],
)
def test_recheck_interval(monkeypatch, now, minutes_since_check, expected):
    @contextmanager
    def fake_log_run(mode, event_id=None):
        yield

    calls = []
    monkeypatch.setattr(cron, "log_run", fake_log_run)
    monkeypatch.setattr(cron, "import_card", lambda event_id: calls.append(event_id) or (0, 0))
    checked_at = None if minutes_since_check is None else now - timedelta(minutes=minutes_since_check)

    cron.recheck_cards(FakeDB(checked_at), now)

    assert bool(calls) is expected
