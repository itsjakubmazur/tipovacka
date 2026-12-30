"""Fills previews and weigh-ins for galas that are already over, archive
included - a finished card is never re-imported, so nothing else would.

Writes only FIGHT_INFO_COLUMNS. Safe to re-run: unchanged fights are skipped.

Usage:
    python backfill_fight_info.py
"""

from oktagon import fetch_fightcard, fight_info_patch, resolve_event_id
from run_logger import log_run
from supabase_client import SupabaseClient


def backfill_event(db: SupabaseClient, event: dict) -> int:
    label = f"OKTAGON {event['number']}" if event.get("number") else event["name"]

    # One bad gala must not stop the other hundred.
    try:
        oktagon_event_id = resolve_event_id(db, event)
        card = fetch_fightcard(oktagon_event_id) if oktagon_event_id else []
    except Exception as exc:
        print(f"{label}: kartu se nepodařilo stáhnout ({exc}), přeskakuji.")
        return 0
    by_id = {fight["oktagon_fight_id"]: fight for fight in card}

    fights = db.select(
        "fights",
        {
            "event_id": f"eq.{event['id']}",
            "oktagon_fight_id": "not.is.null",
            "select": (
                "id,oktagon_fight_id,preview,weigh_in_a_kg,weigh_in_b_kg,"
                "fighter_a:fighters!fights_fighter_a_id_fkey(oktagon_fighter_id)"
            ),
        },
    )
    written = 0
    for db_fight in fights:
        from_api = by_id.get(db_fight["oktagon_fight_id"])
        if not from_api:
            continue
        # Corners can be swapped on an old card since we stored it. Weights
        # are per corner, so turn them round rather than credit the wrong man.
        ours = (db_fight.get("fighter_a") or {}).get("oktagon_fighter_id")
        if ours and ours == from_api["fighter_b"].get("oktagon_fighter_id"):
            from_api = {
                **from_api,
                "weigh_in_a_kg": from_api["weigh_in_b_kg"],
                "weigh_in_b_kg": from_api["weigh_in_a_kg"],
            }
        patch = fight_info_patch(from_api, db_fight)
        if patch:
            db.update("fights", patch, {"id": f"eq.{db_fight['id']}"})
            written += 1
    print(f"{label}: doplněno {written} z {len(fights)} zápasů.")
    return written


def backfill_fight_info() -> None:
    db = SupabaseClient()
    events = db.select(
        "events",
        {
            "status": "eq.completed",
            "select": "id,number,name,oktagon_event_id",
            "order": "event_date.desc",
            "limit": "500",
        },
    )
    total = sum(backfill_event(db, event) for event in events)
    print(f"Hotovo: {len(events)} galavečerů, doplněno {total} zápasů.")


if __name__ == "__main__":
    with log_run("fight_info_backfill"):
        backfill_fight_info()
