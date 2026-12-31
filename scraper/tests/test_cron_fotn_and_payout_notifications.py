"""send_fotn_reminders nudges admins once a started event's real fights
are all graded but nobody's entered Fight of the Night;
send_payout_settled_notifications tells the startovné winner once
every other tipper has checked themselves off as paid."""

from datetime import datetime, timezone

import cron


class FakeDB:
    def __init__(self, tables):
        self._tables = tables
        self.updates = []

    def select(self, table, params):
        return self._tables.get(table, [])

    def update(self, table, values, filters):
        self.updates.append((table, values, filters))


def test_fotn_reminder_fires_once_all_real_fights_are_graded(monkeypatch):
    now = datetime(2026, 7, 12, 20, 0, tzinfo=timezone.utc)
    db = FakeDB(
        {
            "events": [
                {
                    "id": "evt-1",
                    "number": 91,
                    "name": "OKTAGON 91",
                }
            ],
            "fights": [
                {"status": "completed"},
                {"status": "completed"},
            ],
            "profiles": [{"id": "admin-1"}, {"id": "admin-2"}],
        }
    )
    sent = []
    monkeypatch.setattr(cron, "send_to_user", lambda db, uid, title, body, url: sent.append(uid))

    cron.send_fotn_reminders(db, now)

    assert set(sent) == {"admin-1", "admin-2"}
    notified = [u for u in db.updates if u[0] == "events"]
    assert notified == [("events", {"fotn_reminder_sent_at": now.isoformat()}, {"id": "eq.evt-1"})]


def test_fotn_reminder_skipped_when_a_real_fight_is_still_scheduled(monkeypatch):
    now = datetime(2026, 7, 12, 20, 0, tzinfo=timezone.utc)
    db = FakeDB(
        {
            "events": [{"id": "evt-1", "number": 91, "name": "OKTAGON 91"}],
            "fights": [{"status": "completed"}, {"status": "scheduled"}],
            "profiles": [{"id": "admin-1"}],
        }
    )
    sent = []
    monkeypatch.setattr(cron, "send_to_user", lambda db, uid, title, body, url: sent.append(uid))

    cron.send_fotn_reminders(db, now)

    assert sent == []
    assert db.updates == []


def test_payout_settled_notifies_winner_once_everyone_else_paid(monkeypatch):
    now = datetime(2026, 7, 12, 20, 0, tzinfo=timezone.utc)
    db = FakeDB(
        {
            "events": [{"id": "evt-1", "number": 91, "name": "OKTAGON 91"}],
            "event_leaderboard": [
                {
                    "user_id": "alice",
                    "points": 10,
                    "fights_correct_winner": 5,
                    "perfect_card": False,
                    "earliest_prediction_at": "t1",
                },
                {
                    "user_id": "bob",
                    "points": 5,
                    "fights_correct_winner": 3,
                    "perfect_card": False,
                    "earliest_prediction_at": "t2",
                },
            ],
            "event_payouts": [{"user_id": "bob", "paid": True}],
        }
    )
    sent = []
    monkeypatch.setattr(
        cron, "send_to_user", lambda db, uid, title, body, url: sent.append((uid, title))
    )

    cron.send_payout_settled_notifications(db, now)

    assert sent == [("alice", "💰 OKTAGON 91: startovné vyplaceno")]
    notified = [u for u in db.updates if u[0] == "events"]
    assert notified == [
        ("events", {"payout_all_paid_notified_at": now.isoformat()}, {"id": "eq.evt-1"})
    ]


def test_payout_settled_waits_for_everyone(monkeypatch):
    now = datetime(2026, 7, 12, 20, 0, tzinfo=timezone.utc)
    db = FakeDB(
        {
            "events": [{"id": "evt-1", "number": 91, "name": "OKTAGON 91"}],
            "event_leaderboard": [
                {
                    "user_id": "alice",
                    "points": 10,
                    "fights_correct_winner": 5,
                    "perfect_card": False,
                    "earliest_prediction_at": "t1",
                },
                {
                    "user_id": "bob",
                    "points": 5,
                    "fights_correct_winner": 3,
                    "perfect_card": False,
                    "earliest_prediction_at": "t2",
                },
            ],
            "event_payouts": [{"user_id": "bob", "paid": False}],
        }
    )
    sent = []
    monkeypatch.setattr(cron, "send_to_user", lambda db, uid, title, body, url: sent.append(uid))

    cron.send_payout_settled_notifications(db, now)

    assert sent == []
    assert db.updates == []


def test_fotn_reminder_repeats_after_the_interval(monkeypatch):
    """One nudge that lands while nobody's looking used to leave the gala
    stuck forever - the column is a "last sent", not a "sent"."""
    now = datetime(2026, 7, 12, 20, 0, tzinfo=timezone.utc)
    db = FakeDB(
        {
            "events": [
                {
                    "id": "evt-1",
                    "number": 91,
                    "name": "OKTAGON 91",
                    # four hours ago, past FOTN_REMINDER_INTERVAL
                    "fotn_reminder_sent_at": "2026-07-12T16:00:00+00:00",
                }
            ],
            "fights": [{"status": "completed"}],
            "profiles": [{"id": "admin-1"}],
        }
    )
    sent = []
    monkeypatch.setattr(cron, "send_to_user", lambda db, uid, title, body, url: sent.append(uid))

    cron.send_fotn_reminders(db, now)

    assert sent == ["admin-1"]


def test_fotn_reminder_waits_out_the_interval(monkeypatch):
    now = datetime(2026, 7, 12, 20, 0, tzinfo=timezone.utc)
    db = FakeDB(
        {
            "events": [
                {
                    "id": "evt-1",
                    "number": 91,
                    "name": "OKTAGON 91",
                    # only an hour ago
                    "fotn_reminder_sent_at": "2026-07-12T19:00:00+00:00",
                }
            ],
            "fights": [{"status": "completed"}],
            "profiles": [{"id": "admin-1"}],
        }
    )
    sent = []
    monkeypatch.setattr(cron, "send_to_user", lambda db, uid, title, body, url: sent.append(uid))

    cron.send_fotn_reminders(db, now)

    assert sent == []


def test_fotn_reminder_gives_up_after_the_cap(monkeypatch):
    now = datetime(2026, 7, 12, 20, 0, tzinfo=timezone.utc)
    db = FakeDB(
        {
            "events": [
                {
                    "id": "evt-1",
                    "number": 91,
                    "name": "OKTAGON 91",
                    "fotn_reminder_sent_at": "2026-07-12T10:00:00+00:00",
                }
            ],
            "fights": [{"status": "completed"}],
            "profiles": [{"id": "admin-1"}],
            "push_log": [{"id": str(i)} for i in range(cron.FOTN_REMINDER_MAX)],
        }
    )
    sent = []
    monkeypatch.setattr(cron, "send_to_user", lambda db, uid, title, body, url: sent.append(uid))

    cron.send_fotn_reminders(db, now)

    assert sent == []


def _prepaid_event(**overrides):
    return {"id": "evt-1", "number": 101, "name": "OKTAGON 101", "prepaid": True, "payout_sent_to": None, "startovne_czk": 70} | overrides


def test_prepaid_winner_hears_once_the_treasurer_has_sent_the_pot(monkeypatch):
    now = datetime(2027, 1, 17, 12, 0, tzinfo=timezone.utc)
    sent = []
    monkeypatch.setattr(cron, "send_to_user", lambda db, uid, title, body, url: sent.append((uid, body)))
    monkeypatch.setattr(cron, "log_push", lambda *a, **k: None)

    waiting = FakeDB({"events": [_prepaid_event()], "event_payouts": [{"user_id": "bob", "paid": True}]})
    cron.send_payout_settled_notifications(waiting, now)
    assert sent == [] and waiting.updates == []

    done = FakeDB({"events": [_prepaid_event(payout_sent_to="alice")]})
    cron.send_payout_settled_notifications(done, now)
    assert sent == [("alice", "Pokladník ti poslal celý bank, mrkni na účet!")]
    assert done.updates[0][1] == {"payout_all_paid_notified_at": now.isoformat()}


def test_prepaid_pot_counts_every_stake_and_goes_to_the_treasurer(monkeypatch):
    import import_results

    class DB(FakeDB):
        inserted = []

        def insert(self, table, rows):
            self.inserted.extend(rows)

    db = DB(
        {
            "event_leaderboard": [{"user_id": "alice", "nickname": "Alice"}, {"user_id": "bob", "nickname": "Bob"}],
            # three paid, one of them never tipped
            "event_payouts": [{"user_id": u} for u in ("alice", "bob", "cyril")],
            "profiles": [{"id": "boss"}],
            "profile_bank_accounts": [{"bank_account": "x"}],
        }
    )
    sent = []
    monkeypatch.setattr(import_results, "send_to_user", lambda db, uid, title, body, url: sent.append((uid, body, url)))
    monkeypatch.setattr(import_results, "log_push", lambda *a, **k: None)

    import_results._announce_payout_pool(db, "evt-1", _prepaid_event(payouts_enabled=True))

    assert "bere 210 Kč (3× 70 Kč)" in db.inserted[0]["body"]
    assert [s[0] for s in sent] == ["boss"]
    assert "210 Kč" in sent[0][1] and sent[0][2] == "/admin/events/evt-1#startovne"
