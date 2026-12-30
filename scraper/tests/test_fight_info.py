"""Fight previews and weigh-ins: parsing, and a backfill that writes nothing
but those columns."""

import pytest

import backfill_fight_info as backfill
from oktagon import _fight_preview, _weigh_in, fight_info_patch


def test_preview_keeps_paragraphs_and_punctuation():
    raw = {
        "cs": "<h4></h4><p>„Mach“ <strong>MURADOV</strong>. První&nbsp;věta.</p><p>Druhý<br>řádek</p>"
    }
    assert _fight_preview(raw) == "„Mach“ MURADOV. První věta.\n\nDruhý\n\nřádek"


@pytest.mark.parametrize(
    "raw",
    [None, {}, {"cs": "<h4></h4>"}, {"cs": '<div><iframe src="x"></iframe></div>'}, {"de": "Nur Deutsch"}],
)
def test_no_usable_preview(raw):
    assert _fight_preview(raw) is None


@pytest.mark.parametrize("value,expected", [(83.55, 83.55), (77, 77), (None, None), (0, None), ("83", None)])
def test_weigh_in(value, expected):
    assert _weigh_in(value) == expected


def test_patch_never_clears_and_skips_unchanged():
    db_fight = {"preview": "text", "weigh_in_a_kg": 70.2, "weigh_in_b_kg": None}
    api = {"preview": None, "weigh_in_a_kg": 70.2, "weigh_in_b_kg": 70.0}
    assert fight_info_patch(api, db_fight) == {"weigh_in_b_kg": 70.0}


class FakeDB:
    def __init__(self, corner_a):
        self.corner_a = corner_a
        self.updates = []

    def select(self, table, params):
        return [
            {
                "id": "f1",
                "oktagon_fight_id": 9,
                "preview": None,
                "weigh_in_a_kg": None,
                "weigh_in_b_kg": None,
                "fighter_a": {"oktagon_fighter_id": self.corner_a},
            }
        ]

    def update(self, table, values, filters):
        self.updates.append((table, values, filters))


@pytest.mark.parametrize("corner_a,expected", [(1, (70.0, 71.0)), (2, (71.0, 70.0))])
def test_backfill_puts_weights_in_the_right_corner(monkeypatch, corner_a, expected):
    card = [
        {
            "oktagon_fight_id": 9,
            "fighter_a": {"oktagon_fighter_id": 1},
            "fighter_b": {"oktagon_fighter_id": 2},
            "preview": "Popis",
            "weigh_in_a_kg": 70.0,
            "weigh_in_b_kg": 71.0,
        }
    ]
    monkeypatch.setattr(backfill, "resolve_event_id", lambda _db, _e: 5)
    monkeypatch.setattr(backfill, "fetch_fightcard", lambda _id: card)
    db = FakeDB(corner_a)

    assert backfill.backfill_event(db, {"id": "e", "number": 1, "name": "x"}) == 1
    assert db.updates == [
        (
            "fights",
            {"preview": "Popis", "weigh_in_a_kg": expected[0], "weigh_in_b_kg": expected[1]},
            {"id": "eq.f1"},
        )
    ]
