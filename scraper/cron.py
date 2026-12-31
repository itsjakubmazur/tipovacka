"""Single consolidated cron entrypoint, run every ~5 minutes via
cron-job.org dispatching .github/workflows/scraper-cron.yml. Kept as one scheduled job (instead of
several) since GitHub Actions bills a 1-minute minimum per job run no
matter how short the script actually takes - a private repo's free
minutes would otherwise disappear fast.

Does eight things, in order:

1. auto_create_events - creates a 'draft' event (admin-only, see
   src/app/events/page.tsx) for any future numbered OKTAGON fight card
   that shows up on /events/ and isn't in our table yet, prefilled with
   date/location/name straight from OKTAGON.
2. publish_draft_events - 3 days before a draft event starts, flips it
   to 'upcoming' so it becomes visible/tippable; its card is then picked
   up by import_new_cards below like any other event.
3. import_new_cards - once an event has had its number set for at least
   5 minutes (a grace period, in case an admin is still editing it) and
   doesn't have any fights yet, imports the card and notifies everyone
   that it's online.
4. recheck_cards - every ~3h (every ~30 min from the weigh-in on, i.e. from
   9:00 Prague time the day before the gala), re-imports the card for events that aren't
   locked yet (drafts with an imported card included), to catch
   short-notice changes (new/cancelled fight), notifying everyone if
   anything actually changed on a published event.
5. refresh_odds - on every tick (odds move too fast for the 3h card
   recheck interval), refreshes betting odds for events with a card that
   aren't locked yet.
6. send_lock_reminders - events locking within the next hour get a
   personalized "tip before it's too late" push, naming the event and
   how many of its fights that specific user still hasn't tipped.
7. send_lock_notifications - events whose lock_at has just passed get a
   "gala starts, go check everyone's tips" push to everyone subscribed.
8. send_comment_notifications - messages in the shared kecárna since the
   last tick (people's, and topics the app brought up) become one push per
   person, never about their own lines; a mention or a reply says so.
9. check_results - events that have started but aren't completed yet get
   a results import attempt; once every fight has a result AND an admin
   has entered Fight of the Night (not published anywhere, announced at
   the post-event press conference - see admin event detail page), the
   event flips to completed and everyone gets notified that points are
   in.
10. recheck_completed_results - for 3 days after a gala, re-reads its card
   every ~3h and corrects any result OKTAGON changed after the fact,
   recalculating points, telling the affected tippers and saying so in the
   kecárna. Also runs once more right before the follow-up push.
11. send_fotn_reminders - once every fight on a started event is graded
   but nobody's entered Fight of the Night yet, nudges admins that this
   one manual step is all that's blocking the event from completing.
12. send_payout_settled_notifications - tells the startovné winner that the
   treasurer has sent the pot (or, for galas settled afterwards, that every
   other tipper has checked themselves off as paid).
13. send_followup_notifications - at 14:00 Prague time the day after an
   event, everyone who tipped gets a "thanks, go see how you did" push
   and everyone who didn't gets a "here's how everyone else did" push,
   both mentioning when the next gala is and that its card opens
   PUBLISH_DAYS_BEFORE days before it starts.
14. send_season_champion_notifications - at 15:00 Prague time the day after
   the season's last gala (an hour after its follow-up), announces the
   season's champion to everyone, each with their own final rank.
"""

import hashlib
import hmac
import os

from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

import requests

from import_card import import_card, update_odds
from import_fight_stats import import_fight_stats
from import_fighter_history import import_fighter_history
from import_results import import_results
from oktagon import fetch_upcoming_tournaments
from push import log_push, send_to_all, send_to_subscription, send_to_user
from run_logger import log_run
from supabase_client import SupabaseClient

CARD_GRACE_PERIOD = timedelta(minutes=5)
CARD_RECHECK_INTERVAL = timedelta(hours=3)
# Fighters step on the scale from about 9:00 the day before the gala. From
# then until lock the card is read more often, so weights show up as they land.
WEIGH_IN_DAYS_BEFORE = 1
WEIGH_IN_HOUR_PRAGUE = 9
WEIGH_IN_RECHECK_INTERVAL = timedelta(minutes=30)
# The external scheduler ticks every few minutes; if we wake up and the last
# recorded run is older than this, the scheduler was down and something may
# have been missed - tell the admins.
HEARTBEAT_OUTAGE_THRESHOLD = timedelta(minutes=30)
# OKTAGON sometimes corrects a result hours after the gala. Completed events
# are re-read for a few days afterwards, throttled so this isn't an API call
# every five minutes.
RESULT_RECHECK_WINDOW = timedelta(days=3)
RESULT_RECHECK_INTERVAL = timedelta(hours=3)
FOLLOWUP_DAYS_AFTER = 1
FOLLOWUP_HOUR_PRAGUE = 14
HYPE_DAYS_BEFORE = 6
HYPE_HOUR_PRAGUE = 14
LOCK_REMINDER_WINDOW = timedelta(hours=1)
# The missing-FOTN nudge is the one thing blocking a gala from ever finishing,
# so it repeats instead of firing once into a silent phone - but it stops
# nagging after a few tries.
FOTN_REMINDER_INTERVAL = timedelta(hours=3)
FOTN_REMINDER_MAX = 5
# "Card changed" is the only broadcast that can legitimately fire more than
# once per gala; cap it so a scraper flapping on one fight can't spam everyone.
CARD_CHANGED_MAX = 3
MAX_FUTURE_EVENTS = 2
OKTAGON_YOUTUBE_URL = "https://youtube.com/@oktagon_czsk"
PRAGUE_TZ = ZoneInfo("Europe/Prague")
PUBLISH_DAYS_BEFORE = 3
PUBLISH_HOUR_PRAGUE = 9
# "Season is wrapping up" heads-up: once per season, from mid-December on.
SEASON_WRAP_MONTH = 12
SEASON_WRAP_DAY = 15
SEASON_WRAP_HOUR_PRAGUE = 18
# Season champion: an hour after the last gala's follow-up. If the cron was
# down at that moment it still goes out later, but never at night and never
# more than a week late.
SEASON_CHAMPION_HOUR_PRAGUE = 15
SEASON_CHAMPION_QUIET_BEFORE = 9
SEASON_CHAMPION_QUIET_FROM = 21
SEASON_CHAMPION_WINDOW = timedelta(days=7)

# weekday() -> Czech "in <day>" with the right preposition (v/ve)
CZECH_DAY_PREPOSITIONAL = {
    0: "v pondělí",
    1: "v úterý",
    2: "ve středu",
    3: "ve čtvrtek",
    4: "v pátek",
    5: "v sobotu",
    6: "v neděli",
}

# weekday() -> the day name in the form used after "příští" (accusative)
CZECH_DAY_NEXT = {
    0: "pondělí",
    1: "úterý",
    2: "středu",
    3: "čtvrtek",
    4: "pátek",
    5: "sobotu",
    6: "neděli",
}

CZECH_MONTHS_GENITIVE = {
    1: "ledna",
    2: "února",
    3: "března",
    4: "dubna",
    5: "května",
    6: "června",
    7: "července",
    8: "srpna",
    9: "září",
    10: "října",
    11: "listopadu",
    12: "prosince",
}


def event_label(event: dict) -> str:
    # Push-notification titles are tight (iOS truncates around ~30-40 chars,
    # and every title already appends "za hodinu"/"karta je online"/…), so we
    # deliberately keep this to just "OKTAGON 92" and never fold in the
    # subtitle. The full subtitle still shows in-app on the event pages.
    return f"OKTAGON {event['number']}" if event.get("number") else event["name"]


def _parse_dt(value: str) -> datetime:
    return datetime.fromisoformat(value.replace("Z", "+00:00"))


def _format_date_cs(dt: datetime) -> str:
    local = dt.astimezone(PRAGUE_TZ)
    return f"{local.day}. {CZECH_MONTHS_GENITIVE[local.month]} {local.year}"


def auto_create_events(db: SupabaseClient, now: datetime) -> None:
    """Once OKTAGON's own /events/ listing shows a future numbered fight
    card we don't have yet, creates a 'draft' row for it with everything
    OKTAGON already publishes up front (date, location, name) - visible
    to admins only (see src/app/events/page.tsx) until publish_draft_events
    turns it into a real, tippable event closer to the date.

    OKTAGON's API already lists events months ahead, so this only ever
    keeps MAX_FUTURE_EVENTS not-yet-completed events in our own pipeline
    (counting any future event, OKTAGON-sourced or manually created) -
    otherwise the events list would fill up with galas nobody can tip on
    for a long time yet."""
    try:
        tournaments = fetch_upcoming_tournaments()
    except Exception as exc:
        print(f"Nepodařilo se stáhnout listing eventů z OKTAGON API: {exc}")
        return

    existing = db.select(
        "events",
        {
            "is_archive": "eq.false",
            "select": "id,oktagon_event_id,status,event_date,subtitle,subtitle_locked",
        },
    )
    existing_ids = {e["oktagon_event_id"] for e in existing if e["oktagon_event_id"]}
    future_count = sum(
        1
        for e in existing
        if e["status"] != "completed" and e["event_date"] and _parse_dt(e["event_date"]) > now
    )

    # keep the official subtitle fresh on events we already have (OKTAGON
    # often lists just the city first, then swaps in the main-event billing
    # once it's announced) - but never over a hand-edited one
    subtitle_by_oktagon_id = {t["oktagon_event_id"]: t.get("subtitle") for t in tournaments}
    for event in existing:
        oid = event.get("oktagon_event_id")
        new_subtitle = subtitle_by_oktagon_id.get(oid)
        if (
            oid
            and new_subtitle
            and not event.get("subtitle_locked")
            and (event.get("subtitle") or "") != new_subtitle
        ):
            db.update("events", {"subtitle": new_subtitle}, {"id": f"eq.{event['id']}"})
            print(f"Podtitul aktualizován (event {event['id']}): {new_subtitle}")

    tournaments = sorted(tournaments, key=lambda t: t["event_date"])
    for tournament in tournaments:
        if future_count >= MAX_FUTURE_EVENTS:
            break
        if tournament["oktagon_event_id"] in existing_ids:
            continue
        if _parse_dt(tournament["event_date"]) <= now:
            continue

        db.insert(
            "events",
            [
                {
                    "number": tournament["number"],
                    "name": tournament["name"],
                    "subtitle": tournament.get("subtitle"),
                    "event_date": tournament["event_date"],
                    "lock_at": tournament["event_date"],
                    "location": tournament["location"],
                    "oktagon_event_id": tournament["oktagon_event_id"],
                    "status": "draft",
                }
            ],
        )
        future_count += 1
        print(f"Založen návrh eventu: {tournament['name']} ({tournament['event_date']}).")


def _publish_at(event_date: datetime) -> datetime:
    """9:00 Prague time, PUBLISH_DAYS_BEFORE calendar days before the
    event - computed in Prague's local time so it stays 9:00 there
    across the DST switch, not 9:00 UTC."""
    local_date = event_date.astimezone(PRAGUE_TZ) - timedelta(days=PUBLISH_DAYS_BEFORE)
    return local_date.replace(hour=PUBLISH_HOUR_PRAGUE, minute=0, second=0, microsecond=0)


def _hype_at(event_date: datetime) -> datetime:
    """14:00 Prague time, HYPE_DAYS_BEFORE days before the event - the
    "get hyped, watch OKTAGON's YouTube" heads-up, same DST-safe local
    computation as _publish_at."""
    local_date = event_date.astimezone(PRAGUE_TZ) - timedelta(days=HYPE_DAYS_BEFORE)
    return local_date.replace(hour=HYPE_HOUR_PRAGUE, minute=0, second=0, microsecond=0)


def _publish_day_name(event_date: datetime) -> str:
    """The Czech prepositional weekday the tipping card opens on ("ve
    středu") - i.e. the weekday of _publish_at, in Prague time."""
    return CZECH_DAY_PREPOSITIONAL[_publish_at(event_date).weekday()]


def _event_when_phrase(event_date: datetime) -> str:
    """Tail of the hype title after the event name: "příští víkend" for
    a weekend gala, otherwise the specific day ("příští čtvrtek") -
    OKTAGON usually runs on Saturdays but not always."""
    weekday = event_date.astimezone(PRAGUE_TZ).weekday()
    if weekday >= 5:  # Saturday or Sunday
        return "příští víkend"
    return f"příští {CZECH_DAY_NEXT[weekday]}"


def publish_draft_events(db: SupabaseClient, now: datetime) -> None:
    """At 9:00 Prague time, PUBLISH_DAYS_BEFORE days before a draft event
    starts, flips it to 'upcoming' - it becomes visible to tippers
    immediately, and import_new_cards (which only skips status='draft')
    picks up the card on the same/next tick since `number` was already
    set when the draft was created."""
    events = db.select("events", {"status": "eq.draft", "select": "id,number,name,subtitle,event_date"})
    for event in events:
        if not event["event_date"] or now < _publish_at(_parse_dt(event["event_date"])):
            continue
        label = event_label(event)
        db.update("events", {"status": "upcoming"}, {"id": f"eq.{event['id']}"})
        print(f"{label}: zveřejněno tipérům, karta se naimportuje při nejbližším běhu cronu.")


def send_hype_notifications(db: SupabaseClient, now: datetime) -> None:
    """~6 days before a gala (14:00 Prague), a heads-up that links
    straight to OKTAGON's YouTube - there are usually fighter/matchup
    videos up by then. Fires once per event, before the card opens, and
    names the exact weekday tipping starts. Skips (but still marks) an
    event whose card has already opened, so a late deploy doesn't send a
    now-wrong "opens on <day>" message."""
    events = db.select(
        "events",
        {
            "is_archive": "eq.false",
            "status": "neq.completed",
            "hype_notified_at": "is.null",
            "select": "id,number,name,subtitle,event_date",
        },
    )
    for event in events:
        if not event["event_date"]:
            continue
        event_date = _parse_dt(event["event_date"])
        if now < _hype_at(event_date):
            continue

        label = event_label(event)
        if now < _publish_at(event_date):
            with log_run("cron_hype_notification", event["id"]):
                send_to_all(
                    db,
                    f"🔥 {label} už {_event_when_phrase(event_date)}",
                    (
                        "Nalaď se na galavečer — klepnutím se dostaneš rovnou na YouTube "
                        "OKTAGON MMA s videi k zápasům a bojovníkům. Tipovačka se otevře "
                        f"{_publish_day_name(event_date)}."
                    ),
                    OKTAGON_YOUTUBE_URL,
                    kind="hype",
                    event_id=event["id"],
                )
            print(f"{label}: upoutávka na YouTube odeslána.")
        db.update("events", {"hype_notified_at": now.isoformat()}, {"id": f"eq.{event['id']}"})


def _refresh_fighter_history(event_id: str) -> None:
    """Who the fighters on this card have faced in OKTAGON before. Pure
    decoration around the tip card, so a failure here is logged and dropped
    rather than allowed to take the rest of the tick down with it."""
    try:
        with log_run("cron_fighter_history", event_id):
            import_fighter_history(event_id)
    except Exception as exc:
        print(f"Historii bojovníků se nepodařilo doplnit: {exc}")


def _refresh_fight_stats(event_id: str) -> None:
    """Per-fight tracking stats, from a third-party system with no promises
    towards us - same deal: best effort, never fatal."""
    try:
        with log_run("cron_fight_stats", event_id):
            import_fight_stats(event_id)
    except Exception as exc:
        print(f"Statistiky zápasů se nepodařilo doplnit: {exc}")


def import_new_cards(db: SupabaseClient, now: datetime) -> None:
    events = db.select(
        "events",
        {
            "is_archive": "eq.false",
            "number": "not.is.null",
            # not just "neq.draft" - a stale card_notified_at on an
            # already-locked/completed event (e.g. hit by this same bug
            # weeks ago) must never trigger a "you can tip now" push for
            # a gala that's long over.
            "status": "eq.upcoming",
            "card_notified_at": "is.null",
            "created_at": f"lte.{(now - CARD_GRACE_PERIOD).isoformat()}",
            "select": "id,number,name,subtitle",
        },
    )
    for event in events:
        label = event_label(event)
        fights = db.select("fights", {"event_id": f"eq.{event['id']}", "select": "id", "limit": "1"})
        if fights:
            # card was already imported by an admin while this event was
            # still a draft (see triggerSherdogImport in the admin event
            # detail page) - nothing new to import, but tippers are only
            # seeing the event for the first time now that it's
            # published, so they still need the "card is online" push.
            created = 1
        else:
            with log_run("cron_card_import", event["id"]):
                created, _ = import_card(event["id"])

        now_iso = datetime.now(timezone.utc).isoformat()
        db.update("events", {"card_checked_at": now_iso}, {"id": f"eq.{event['id']}"})
        if created > 0:
            # Guarded the same way the push is: an event whose card yielded
            # nothing new stays in this selection on every tick, and two dozen
            # API calls per tick is not the price of a decoration.
            _refresh_fighter_history(event["id"])
            db.update("events", {"card_notified_at": now_iso}, {"id": f"eq.{event['id']}"})
            send_to_all(
                db,
                f"🥊 {label}: karta je online",
                "Zápasy byly zveřejněny, můžeš tipovat!",
                f"/events/{event['id']}",
                pref="notify_card_updates",
                kind="card_online",
                event_id=event["id"],
            )
            # Kick off the kecárna with a system message, so the chat isn't a
            # cold empty box when everyone lands to tip.
            try:
                db.insert(
                    "event_comments",
                    [
                        {
                            "event_id": event["id"],
                            "user_id": None,
                            "is_system": True,
                            "body": (
                                f"🥊 Karta na {label} je venku! Natipuj vítěze, způsob a kolo. "
                                "Kdo si troufne na perfektní kartu?"
                            ),
                        }
                    ],
                )
            except Exception as exc:
                print(f"Nepodařilo se založit systémovou hlášku v kecárně: {exc}")


def _card_recheck_interval(event_date: str | None, now: datetime) -> timedelta:
    if not event_date:
        return CARD_RECHECK_INTERVAL
    local_date = _parse_dt(event_date).astimezone(PRAGUE_TZ) - timedelta(days=WEIGH_IN_DAYS_BEFORE)
    weigh_in_at = local_date.replace(hour=WEIGH_IN_HOUR_PRAGUE, minute=0, second=0, microsecond=0)
    return WEIGH_IN_RECHECK_INTERVAL if now >= weigh_in_at else CARD_RECHECK_INTERVAL


def recheck_cards(db: SupabaseClient, now: datetime) -> None:
    """Also covers draft events whose card was already imported (e.g. by
    an admin ahead of publishing) - their cards used to silently rot
    with stale fights until publish. Drafts are invisible to tippers, so
    changes there don't push a notification."""
    events = db.select(
        "events",
        {
            "is_archive": "eq.false",
            "number": "not.is.null",
            "status": "neq.completed",
            "select": "id,number,name,subtitle,event_date,lock_at,status,card_checked_at",
        },
    )
    for event in events:
        checked_at = event["card_checked_at"]
        if checked_at and now - _parse_dt(checked_at) < _card_recheck_interval(
            event["event_date"], now
        ):
            continue
        if event["lock_at"] and event["lock_at"] <= now.isoformat():
            continue
        # no card yet - that's import_new_cards' job (with its own notify flow)
        fights = db.select("fights", {"event_id": f"eq.{event['id']}", "select": "id", "limit": "1"})
        if not fights:
            continue

        label = event_label(event)
        with log_run("cron_card_recheck", event["id"]):
            created, cancelled = import_card(event["id"])

        db.update(
            "events",
            {"card_checked_at": datetime.now(timezone.utc).isoformat()},
            {"id": f"eq.{event['id']}"},
        )
        if created > 0:
            _refresh_fighter_history(event["id"])
        if (created > 0 or cancelled > 0) and event["status"] != "draft":
            # The card keeps being imported either way - only the push is
            # capped. A fight that flaps between imported and cancelled would
            # otherwise buzz everyone's phone every three hours until lock.
            sent_before = db.select(
                "push_log",
                {"event_id": f"eq.{event['id']}", "kind": "eq.card_changed", "select": "id"},
            )
            if len(sent_before) >= CARD_CHANGED_MAX:
                print(f"{label}: karta se změnila, ale limit upozornění vyčerpán.")
                continue
            send_to_all(
                db,
                f"🔄 {label}: karta se změnila",
                "Na zápasové kartě nastala změna, zkontroluj a tipuj!",
                f"/events/{event['id']}",
                pref="notify_card_updates",
                kind="card_changed",
                event_id=event["id"],
            )


def refresh_odds(db: SupabaseClient, now: datetime) -> None:
    """Betting odds move right up until lock, so unlike the rest of the
    card they're refreshed on every cron tick (not gated by
    CARD_RECHECK_INTERVAL) for any event that already has a card and
    isn't locked yet."""
    events = db.select(
        "events",
        {
            "is_archive": "eq.false",
            "oktagon_event_id": "not.is.null",
            "card_notified_at": "not.is.null",
            "status": "not.in.(draft,completed)",
            "select": "id,oktagon_event_id,lock_at",
        },
    )
    for event in events:
        if event["lock_at"] and event["lock_at"] <= now.isoformat():
            continue
        # strict: an unparseable payload marks the run as an error (and
        # alerts admins on a streak) instead of a silent "success" - but it
        # must not take the rest of the tick (lock reminders, results) down.
        try:
            with log_run("cron_odds_refresh", event["id"]):
                update_odds(db, event["id"], event["oktagon_event_id"], strict=True)
        except Exception as exc:
            print(f"Kurzy se nepodařilo obnovit: {exc}")


def send_lock_reminders(db: SupabaseClient, now: datetime) -> None:
    """Personalized per-user, unlike the other cron pushes - each
    subscriber gets their own "X z Y zápasů" tally, computed from their
    predictions against the event's tippable (non-cancelled) fights, so
    someone who's already fully tipped sees that instead of a generic
    nudge."""
    events = db.select(
        "events",
        {
            "is_archive": "eq.false",
            "status": "not.in.(draft,completed)",
            "reminder_sent_at": "is.null",
            "lock_at": f"lte.{(now + LOCK_REMINDER_WINDOW).isoformat()}",
            "select": "id,number,name,subtitle,lock_at,payouts_enabled,prepaid,startovne_czk",
        },
    )
    events = [e for e in events if e["lock_at"] and e["lock_at"] >= now.isoformat()]

    for event in events:
        label = event_label(event)
        with log_run("cron_lock_reminder", event["id"]):
            fights = db.select(
                "fights",
                {"event_id": f"eq.{event['id']}", "status": "neq.cancelled", "select": "id"},
            )
            fight_ids = [f["id"] for f in fights]
            total = len(fight_ids)

            if total == 0:
                print(f"{label}: karta ještě nemá žádné zápasy, reminder přeskočen.")
            else:
                user_ids = {row["user_id"] for row in db.select("push_subscriptions", {"select": "user_id"})}
                opted_out = {
                    p["id"] for p in db.select("profiles", {"notify_reminders": "eq.false", "select": "id"})
                }
                predictions = db.select(
                    "predictions",
                    {"fight_id": f"in.({','.join(fight_ids)})", "select": "user_id"},
                )
                tipped_counts: dict[str, int] = {}
                for prediction in predictions:
                    tipped_counts[prediction["user_id"]] = tipped_counts.get(prediction["user_id"], 0) + 1

                # the Fight of the Night pick scores too, so a reminder that
                # ignores it can tell someone they're done when they aren't
                fotn_picked = {
                    b["user_id"]
                    for b in db.select(
                        "bonus_predictions",
                        {"event_id": f"eq.{event['id']}", "select": "user_id"},
                    )
                }

                # without startovné there is no tipping, so that comes first
                prepaid = event.get("payouts_enabled") and event.get("prepaid")
                paid = (
                    {
                        p["user_id"]
                        for p in db.select(
                            "event_payouts",
                            {"event_id": f"eq.{event['id']}", "paid": "eq.true", "select": "user_id"},
                        )
                    }
                    if prepaid
                    else set()
                )

                targets = user_ids - opted_out
                for user_id in targets:
                    have = tipped_counts.get(user_id, 0)
                    missing_fotn = user_id not in fotn_picked
                    if prepaid and user_id not in paid:
                        body = (
                            f"Nemáš potvrzené startovné {event['startovne_czk']} Kč. "
                            "Bez něj se netipuje, máš na to poslední hodinu!"
                        )
                    elif have >= total and not missing_fotn:
                        body = f"Máš tipnuto všech {total} zápasů, nic dalšího tě nečeká!"
                    elif have >= total:
                        body = (
                            f"Máš tipnuto všech {total} zápasů, ale chybí ti tip na zápas "
                            "večera (+2 b.)!"
                        )
                    else:
                        body = f"Máš tipnuto {have} z {total} zápasů, nezapomeň dotipovat!"
                        if missing_fotn:
                            body += " Chybí ti i tip na zápas večera."
                    send_to_user(
                        db,
                        user_id,
                        f"⏰ {label} začíná za hodinu",
                        body,
                        f"/events/{event['id']}",
                        badge=max(total - have, 0) + int(missing_fotn),
                    )
                # one row for the whole campaign - the body differs per user,
                # so log the shape of it rather than one particular tally
                log_push(
                    db,
                    kind="lock_reminder",
                    title=f"⏰ {label} začíná za hodinu",
                    body="Máš tipnuto X z Y zápasů (každému vlastní).",
                    recipients=len(targets),
                    event_id=event["id"],
                )

            db.update(
                "events",
                {"reminder_sent_at": now.isoformat()},
                {"id": f"eq.{event['id']}"},
            )


def send_lock_notifications(db: SupabaseClient, now: datetime) -> None:
    events = db.select(
        "events",
        {
            "is_archive": "eq.false",
            "status": "not.in.(draft,completed)",
            "lock_notified_at": "is.null",
            "lock_at": f"lte.{now.isoformat()}",
            "select": "id,number,name,subtitle",
        },
    )
    for event in events:
        label = event_label(event)
        with log_run("cron_lock_notification", event["id"]):
            send_to_all(
                db,
                f"🔒 {label} začíná",
                "Tipy jsou uzavřené, mrkni na žebříček, kdo na koho tipoval!",
                f"/leaderboard?eventId={event['id']}",
                kind="lock",
                event_id=event["id"],
            )
            db.update(
                "events",
                {"lock_notified_at": now.isoformat()},
                {"id": f"eq.{event['id']}"},
            )


def post_chat_topics(now: datetime) -> None:
    """Has the web app post its own topics (the duel draw, the belt, the
    weigh-in) into the kecárna; the rules for them live there. Right before
    send_comment_notifications, so the push goes out in the same run.

    Signed with a key both sides already hold. The key itself never travels:
    whoever ends up answering at that address learns only a signature that
    expires in minutes."""
    app_url = os.environ.get("APP_URL")
    if not app_url:
        return
    stamp = str(int(now.timestamp()))
    signature = hmac.new(
        os.environ["SUPABASE_SERVICE_ROLE_KEY"].encode(), f"chat-topics:{stamp}".encode(), hashlib.sha256
    ).hexdigest()
    # a bonus: whatever happens here must not stop results from being fetched
    try:
        resp = requests.post(
            f"{app_url.rstrip('/')}/api/internal/chat-topics",
            headers={"X-Timestamp": stamp, "X-Signature": signature},
            timeout=30,
        )
        print(f"Témata do kecárny: HTTP {resp.status_code} {resp.text[:200]}")
    except requests.RequestException as exc:
        print(f"Témata do kecárny se nepodařilo poslat: {exc}")


def send_comment_notifications(db: SupabaseClient, now: datetime) -> None:
    """Everything new in the shared kecárna since the last tick, as one push per
    person: a lively evening would otherwise fire a push a second. Nobody hears
    about their own messages, and a mention or a reply says so in the title.

    Topics the app brought up by itself count too. Its other messages (a new
    card, results) already have a push of their own."""
    comments = db.select(
        "event_comments",
        {
            "notified_at": "is.null",
            "or": "(is_system.eq.false,topic_key.not.is.null)",
            "select": "id,user_id,body,gif_url,reply_to,mentions,topic_key,created_at",
            "order": "created_at.asc",
        },
    )
    if not comments:
        return

    reply_ids = {c["reply_to"] for c in comments if c.get("reply_to")}
    replied_author = {}
    if reply_ids:
        replied_author = {
            c["id"]: c["user_id"]
            for c in db.select("event_comments", {"id": f"in.({','.join(reply_ids)})", "select": "id,user_id"})
        }

    # Ticked off before sending: a push that fails halfway must not ring the
    # same phones again on every tick.
    ids = ",".join(c["id"] for c in comments)
    db.update("event_comments", {"notified_at": now.isoformat()}, {"id": f"in.({ids})"})

    profiles = db.select("profiles", {"select": "id,nickname,notify_comments"})
    nicknames = {p["id"]: p["nickname"] or "Někdo" for p in profiles}
    allowed = {p["id"] for p in profiles if p.get("notify_comments", True)}
    subscriptions = [
        s
        for s in db.select("push_subscriptions", {"select": "id,endpoint,p256dh,auth,user_id"})
        if s["user_id"] in allowed
    ]

    recipients = set()
    with log_run("cron_comment_notification", None):
        for sub in subscriptions:
            user_id = sub["user_id"]
            missed = [c for c in comments if c["user_id"] != user_id]
            if not missed:
                continue
            title, body = _comment_push(user_id, missed, nicknames, replied_author)
            send_to_subscription(db, sub, title, body, "/kecarna", tag="kecarna")
            recipients.add(user_id)
        if recipients:
            log_push(
                db,
                kind="comments",
                title="Nové zprávy v kecárně",
                body=f"Počet zpráv: {len(comments)}",
                recipients=len(recipients),
            )


def _comment_push(
    user_id: str, missed: list[dict], nicknames: dict[str, str], replied_author: dict[str, str]
) -> tuple[str, str]:
    def is_reply(comment: dict) -> bool:
        return replied_author.get(comment.get("reply_to")) == user_id

    def is_mention(comment: dict) -> bool:
        return user_id in (comment.get("mentions") or [])

    # a new poll wants everyone's answer, so it beats whatever was said around it
    polls = [c for c in missed if (c.get("topic_key") or "").startswith("poll:")]
    if polls:
        question = polls[-1]["body"].removeprefix("Nová anketa: ")
        return "📊 V kecárně je nová anketa, koukni na to", question

    # what is meant for this person goes first, else the latest message
    personal = [c for c in missed if is_reply(c) or is_mention(c)]
    comment = (personal or missed)[-1]
    author = nicknames.get(comment["user_id"], "Někdo") if comment["user_id"] else None
    text = (comment.get("body") or "").strip() or "GIF"
    preview = text if len(text) <= 120 else f"{text[:119]}…"

    if is_reply(comment):
        title = f"{author} ti odpověděl/a v kecárně"
    elif is_mention(comment):
        title = f"{author} tě zmínil/a v kecárně"
    elif len(missed) > 1:
        return f"Nové zprávy v kecárně: {len(missed)}", f"{author}: {preview}" if author else preview
    else:
        title = f"{author} v kecárně" if author else "Kecárna"
    if len(missed) > 1:
        preview += f" (celkem nových zpráv: {len(missed)})"
    return title, preview


def check_results(db: SupabaseClient, now: datetime) -> None:
    events = db.select(
        "events",
        {
            "is_archive": "eq.false",
            "status": "not.in.(draft,completed)",
            "lock_at": f"lt.{now.isoformat()}",
            "number": "not.is.null",
            "select": "id,number,name,subtitle,payouts_enabled,prepaid",
        },
    )
    for event in events:
        label = event_label(event)
        with log_run("cron_results", event["id"]):
            try:
                import_results(event["id"])
            except SystemExit:
                print(f"Import výsledků pro {label} selhal, pokračuji dalším galavečerem.")
                continue

        refreshed = db.select("events", {"id": f"eq.{event['id']}", "select": "status"})[0]
        if refreshed["status"] == "completed":
            # Only on the tick the gala actually finishes on. An event sits
            # here uncompleted for as long as it takes an admin to enter the
            # Fight of the Night, and refreshing two dozen fighters' history
            # every tick for days is not what "best effort" should mean.
            # Stats that land in the external system late are picked up by
            # recheck_event_results instead.
            _refresh_fight_stats(event["id"])
            _refresh_fighter_history(event["id"])

            body = "Turnaj je za námi, podívej se na výsledky tipovačky i s Fight of the Night!"
            if event.get("payouts_enabled", True) and not event.get("prepaid"):
                body += " QR platbu pro vítěze startovného najdeš na stránce galavečera."
            send_to_all(
                db,
                f"🏆 {label}: výsledky jsou hotové",
                body,
                f"/leaderboard?eventId={event['id']}",
                kind="results_done",
                event_id=event["id"],
            )


def recheck_completed_results(db: SupabaseClient, now: datetime) -> None:
    """Re-reads a finished gala's card looking for corrected results.

    check_results only ever looks at events that aren't completed yet, and
    import_results used to skip any fight it had already graded - so a winner
    OKTAGON fixed after the fact never reached us. This closes both ends:
    every few hours for RESULT_RECHECK_WINDOW after the gala, the card is
    compared against what we stored, and anything that moved is corrected,
    recalculated and announced."""
    events = db.select(
        "events",
        {
            "is_archive": "eq.false",
            "status": "eq.completed",
            "number": "not.is.null",
            "select": "id,number,name,subtitle,event_date,results_rechecked_at",
        },
    )
    for event in events:
        if not event["event_date"]:
            continue
        event_date = _parse_dt(event["event_date"])
        if now - event_date > RESULT_RECHECK_WINDOW:
            continue
        last = event.get("results_rechecked_at")
        if last and now - _parse_dt(last) < RESULT_RECHECK_INTERVAL:
            continue

        recheck_event_results(db, now, event)


def recheck_event_results(db: SupabaseClient, now: datetime, event: dict) -> None:
    """One re-check pass, also used right before the follow-up push so the
    numbers people are being sent to look at are the final ones."""
    with log_run("cron_results_recheck", event["id"]):
        try:
            import_results(event["id"])
        except SystemExit:
            print(f"Rekontrola výsledků pro {event_label(event)} selhala, pokračuji.")
    _refresh_fight_stats(event["id"])
    db.update(
        "events",
        {"results_rechecked_at": now.isoformat()},
        {"id": f"eq.{event['id']}"},
    )


def send_fotn_reminders(db: SupabaseClient, now: datetime) -> None:
    """Fight of the Night is the one manual step blocking an event from
    ever completing (no leaderboard bonus, no payout, no "results done"
    push) - nudge admins once every real (non-cancelled/no_contest)
    fight is graded but nobody's entered it yet.

    Repeats every FOTN_REMINDER_INTERVAL up to FOTN_REMINDER_MAX times: one
    push that arrives while nobody's looking used to leave the gala stuck
    indefinitely. fotn_reminder_sent_at is therefore "last sent", not "sent"."""
    events = db.select(
        "events",
        {
            "is_archive": "eq.false",
            "status": "not.in.(draft,completed)",
            "actual_fotn_fight_id": "is.null",
            "lock_at": f"lte.{now.isoformat()}",
            "select": "id,number,name,subtitle,fotn_reminder_sent_at",
        },
    )
    for event in events:
        last_sent = event.get("fotn_reminder_sent_at")
        if last_sent and now - _parse_dt(last_sent) < FOTN_REMINDER_INTERVAL:
            continue
        already = db.select(
            "push_log",
            {"event_id": f"eq.{event['id']}", "kind": "eq.fotn_missing", "select": "id"},
        )
        if len(already) >= FOTN_REMINDER_MAX:
            continue

        fights = db.select(
            "fights",
            {
                "event_id": f"eq.{event['id']}",
                "status": "not.in.(cancelled,no_contest)",
                "select": "status",
            },
        )
        if not fights or any(f["status"] != "completed" for f in fights):
            continue

        label = event_label(event)
        admins = db.select("profiles", {"is_admin": "eq.true", "select": "id"})
        for admin in admins:
            send_to_user(
                db,
                admin["id"],
                f"⚠️ {label}: chybí Fight of the Night",
                "Všechny zápasy jsou odbodované, ale eventu chybí Fight of the Night - bez něj se nedokončí.",
                f"/admin/events/{event['id']}",
            )
        log_push(
            db,
            kind="fotn_missing",
            title=f"⚠️ {label}: chybí Fight of the Night",
            body="Všechny zápasy jsou odbodované, ale eventu chybí Fight of the Night.",
            recipients=len(admins),
            event_id=event["id"],
        )
        db.update(
            "events",
            {"fotn_reminder_sent_at": now.isoformat()},
            {"id": f"eq.{event['id']}"},
        )
        print(
            f"{label}: chybí Fight of the Night, admini upozorněni "
            f"({len(already) + 1}/{FOTN_REMINDER_MAX})."
        )


def send_payout_settled_notifications(db: SupabaseClient, now: datetime) -> None:
    """Tells the winner their money is there instead of leaving them to
    notice: for a prepaid gala once the treasurer marks the pot as sent,
    otherwise once every other tipper has checked themselves off as paid."""
    events = db.select(
        "events",
        {
            "is_archive": "eq.false",
            "status": "eq.completed",
            "payouts_enabled": "eq.true",
            "payout_all_paid_notified_at": "is.null",
            "select": "id,number,name,subtitle,prepaid,payout_sent_to",
        },
    )
    for event in events:
        if event.get("prepaid"):
            if event.get("payout_sent_to"):
                _notify_payout_settled(
                    db, now, event, event["payout_sent_to"], "Pokladník ti poslal celý bank, mrkni na účet!"
                )
            continue

        rows = db.select(
            "event_leaderboard",
            {
                "event_id": f"eq.{event['id']}",
                "select": "user_id,points,fights_correct_winner,perfect_card,earliest_prediction_at",
                "order": "points.desc,fights_correct_winner.desc,perfect_card.desc,earliest_prediction_at.asc",
            },
        )
        if len(rows) < 2:
            continue

        winner, others = rows[0], rows[1:]
        payouts = db.select(
            "event_payouts", {"event_id": f"eq.{event['id']}", "select": "user_id,paid"}
        )
        paid_by_user = {p["user_id"]: p["paid"] for p in payouts}
        if not all(paid_by_user.get(o["user_id"], False) for o in others):
            continue

        _notify_payout_settled(
            db, now, event, winner["user_id"], "Všichni ti poslali startovné, máš vybráno!"
        )


def _notify_payout_settled(
    db: SupabaseClient, now: datetime, event: dict, user_id: str, body: str
) -> None:
    title = f"💰 {event_label(event)}: startovné vyplaceno"
    send_to_user(db, user_id, title, body, f"/events/{event['id']}")
    log_push(db, kind="payout_settled", title=title, body=body, recipients=1, event_id=event["id"])
    db.update(
        "events",
        {"payout_all_paid_notified_at": now.isoformat()},
        {"id": f"eq.{event['id']}"},
    )
    print(f"{event_label(event)}: startovné vyplaceno, vítěz upozorněn.")


def _followup_at(event_date: datetime) -> datetime:
    """14:00 Prague time, FOLLOWUP_DAYS_AFTER calendar days after the
    event - computed in Prague's local time for the same DST-safety
    reason as _publish_at."""
    local_date = event_date.astimezone(PRAGUE_TZ) + timedelta(days=FOLLOWUP_DAYS_AFTER)
    return local_date.replace(hour=FOLLOWUP_HOUR_PRAGUE, minute=0, second=0, microsecond=0)


def _next_event_text(db: SupabaseClient, now: datetime) -> str:
    # Drafts are only hidden from the public site - we already know the date,
    # so include them here instead of saying "we don't know yet".
    events = db.select(
        "events",
        {"is_archive": "eq.false", "select": "id,number,name,subtitle,event_date"},
    )
    future = [e for e in events if e["event_date"] and _parse_dt(e["event_date"]) > now]
    if not future:
        return "Termín dalšího galavečeru ještě nevíme, sledujte upozornění."

    next_event = min(future, key=lambda e: e["event_date"])
    label = event_label(next_event)
    date_str = _format_date_cs(_parse_dt(next_event["event_date"]))
    return f"Další galavečer je {label} ({date_str}), tipovačka se otevře {PUBLISH_DAYS_BEFORE} dny předtím."


def send_followup_notifications(db: SupabaseClient, now: datetime) -> None:
    events = db.select(
        "events",
        {
            "is_archive": "eq.false",
            "status": "neq.draft",
            "followup_notified_at": "is.null",
            "select": "id,number,name,subtitle,event_date",
        },
    )
    for event in events:
        if not event["event_date"] or now < _followup_at(_parse_dt(event["event_date"])):
            continue

        # The last word on this gala goes out now, so make sure it's the right
        # one: one final pass over the results before anyone is sent to look
        # at the standings.
        recheck_event_results(db, now, event)

        label = event_label(event)
        fights = db.select("fights", {"event_id": f"eq.{event['id']}", "select": "id"})
        participant_ids: set[str] = set()
        if fights:
            fight_ids = ",".join(f["id"] for f in fights)
            predictions = db.select("predictions", {"fight_id": f"in.({fight_ids})", "select": "user_id"})
            participant_ids = {p["user_id"] for p in predictions}

        with log_run("cron_followup_notification", event["id"]):
            next_event_text = _next_event_text(db, now)
            profiles = db.select("profiles", {"select": "id"})
            for profile in profiles:
                if profile["id"] in participant_ids:
                    send_to_user(
                        db,
                        profile["id"],
                        f"🙌 {label}: díky za tipy!",
                        f"Mrkni na žebříčky, jak se dařilo ostatním. {next_event_text}",
                        f"/leaderboard?eventId={event['id']}",
                    )
                else:
                    send_to_user(
                        db,
                        profile["id"],
                        f"👀 {label} je za námi",
                        f"Mrkni, jak se dařilo ostatním v žebříčku. {next_event_text}",
                        f"/leaderboard?eventId={event['id']}",
                    )
            log_push(
                db,
                kind="followup",
                title=f"🙌 {label}: díky za tipy!",
                body="Ohlédnutí za galavečerem a pozvánka na další.",
                recipients=len(profiles),
                event_id=event["id"],
            )
            db.update(
                "events",
                {"followup_notified_at": now.isoformat()},
                {"id": f"eq.{event['id']}"},
            )


def send_season_wrap_warning(db: SupabaseClient, now: datetime) -> None:
    """Once per season, from mid-December, a personalized "here's where you
    stand, the race is closing" nudge - rank, points, and the gap to the spot
    above. Fires exactly once (guarded by season_notifications) for anyone with
    push on who hasn't opted out of reminders."""
    local = now.astimezone(PRAGUE_TZ)
    in_window = local.month == SEASON_WRAP_MONTH and (
        local.day > SEASON_WRAP_DAY
        or (local.day == SEASON_WRAP_DAY and local.hour >= SEASON_WRAP_HOUR_PRAGUE)
    )
    if not in_window:
        return

    season = local.year
    already = db.select(
        "season_notifications",
        {"season": f"eq.{season}", "kind": "eq.wrap_warning", "select": "season"},
    )
    if already:
        return

    rows = db.select(
        "season_leaderboard",
        {"season": f"eq.{season}", "order": "points.desc", "select": "user_id,nickname,points"},
    )
    if len(rows) < 2:
        return  # not enough of a race yet; try again next tick within the window

    with log_run("cron_season_wrap"):
        total = len(rows)
        subscribers = {r["user_id"] for r in db.select("push_subscriptions", {"select": "user_id"})}
        opted_out = {
            p["id"] for p in db.select("profiles", {"notify_reminders": "eq.false", "select": "id"})
        }
        rank_by_user = {row["user_id"]: idx for idx, row in enumerate(rows)}

        for user_id in subscribers - opted_out:
            idx = rank_by_user.get(user_id)
            if idx is None:
                continue
            points = rows[idx]["points"]
            if idx == 0:
                body = (
                    f"Vedeš sezónu {season} s {points} b.! Udržíš první místo až do konce roku?"
                )
            else:
                gap = rows[idx - 1]["points"] - points
                body = (
                    f"Jsi {idx + 1}. z {total} v sezóně {season} ({points} b.). Na {idx}. místo "
                    f"ztrácíš {gap} b. – ještě se to dá dohnat!"
                )
            send_to_user(db, user_id, f"🏁 Sezóna {season} finišuje", body, "/leaderboard")

        log_push(
            db,
            kind="season_wrap",
            title=f"🏁 Sezóna {season} finišuje",
            body="Pořadí, body a ztráta na místo výš (každému vlastní).",
            recipients=len(subscribers - opted_out),
        )
        db.insert("season_notifications", [{"season": season, "kind": "wrap_warning"}])
        print(f"Season wrap warning odeslán pro sezónu {season} ({total} hráčů).")


def _finished_season(events: list[dict], now: datetime) -> tuple[int, dict] | None:
    """(season, its last gala) once that gala is completed, else None.

    The last gala has to be a December one - otherwise any quiet stretch
    between two galas would crown a champion mid-season - and a draft still
    to come this year keeps the season open. Kept in step with isSeasonOver
    in src/lib/season-over.ts. UTC year, same as season_leaderboard."""
    dated = [
        (_parse_dt(e["event_date"]).astimezone(timezone.utc), e) for e in events if e["event_date"]
    ]
    past = [d for d, _ in dated if d <= now]
    if not past:
        return None
    season = max(past).year
    last_date, last = max(((d, e) for d, e in dated if d.year == season), key=lambda x: x[0])
    if last["status"] != "completed" or last_date.month != 12:
        return None
    return season, last


def send_season_champion_notifications(db: SupabaseClient, now: datetime) -> None:
    """Once per season, at 15:00 Prague time the day after its last gala:
    who won, and where each tipper finished."""
    events = db.select(
        "events", {"is_archive": "eq.false", "select": "id,status,event_date"}
    )
    finished = _finished_season(events, now)
    if not finished:
        return
    season, last_event = finished

    due = _followup_at(_parse_dt(last_event["event_date"])).replace(
        hour=SEASON_CHAMPION_HOUR_PRAGUE
    )
    local_hour = now.astimezone(PRAGUE_TZ).hour
    if not due <= now < due + SEASON_CHAMPION_WINDOW:
        return
    if not SEASON_CHAMPION_QUIET_BEFORE <= local_hour < SEASON_CHAMPION_QUIET_FROM:
        return

    already = db.select(
        "season_notifications",
        {"season": f"eq.{season}", "kind": "eq.champion", "select": "season"},
    )
    if already:
        return

    # The full tiebreak chain the leaderboard page uses - ordering by points
    # alone could announce someone else than the board shows.
    rows = db.select(
        "season_leaderboard",
        {
            "season": f"eq.{season}",
            "select": "user_id,nickname,points",
            "order": (
                "points.desc,fights_correct_winner.desc,perfect_cards.desc,"
                "earliest_prediction_at.asc.nullslast"
            ),
        },
    )
    if not rows:
        return

    with log_run("cron_season_champion"):
        subscribers = {r["user_id"] for r in db.select("push_subscriptions", {"select": "user_id"})}
        # Claimed before sending: a crash halfway must not announce the
        # champion again on every following tick.
        db.insert("season_notifications", [{"season": season, "kind": "champion"}])

        champion = rows[0]
        champion_name = champion["nickname"] or "Bez přezdívky"
        total = len(rows)
        rank_by_user = {row["user_id"]: i + 1 for i, row in enumerate(rows)}
        board_url = f"/leaderboard?view=season&eventId={last_event['id']}"
        title = f"🏆 Sezónu {season} vyhrává {champion_name}"

        for user_id in subscribers:
            rank = rank_by_user.get(user_id)
            if rank == 1:
                message = (
                    f"🏆 Sezóna {season} je tvoje!",
                    f"Gratulujeme k titulu! Máš {champion['points']} b. a 1. místo z {total}.",
                    board_url,
                )
            elif rank:
                message = (
                    title,
                    f"Ty končíš {rank}. z {total} ({rows[rank - 1]['points']} b.). "
                    "Mrkni na svou sezónu v číslech.",
                    # explicit season: plain /wrapped means the current year
                    f"/wrapped?season={season}",
                )
            else:
                message = (title, "Mrkni na konečné pořadí sezóny.", board_url)
            try:
                send_to_user(db, user_id, *message)
            except Exception as exc:  # noqa: BLE001 - one bad device must not stop the rest
                print(f"Vyhlášení sezóny se nepodařilo poslat uživateli {user_id}: {exc}")

        log_push(
            db,
            kind="season_champion",
            title=title,
            body="Vyhlášení sezóny a konečné umístění (každému vlastní).",
            recipients=len(subscribers),
            event_id=last_event["id"],
        )
        print(f"Vyhlášení sezóny {season} odesláno, vítěz: {champion_name}.")


def _alert_all_admins(db: SupabaseClient, title: str, body: str, url: str) -> None:
    admins = db.select(
        "profiles",
        {"or": "(is_admin.eq.true,is_superadmin.eq.true)", "select": "id"},
    )
    log_push(db, kind="ops_alert", title=title, body=body[:180], recipients=len(admins))
    for admin in admins:
        try:
            send_to_user(db, admin["id"], title, body[:180], url)
        except Exception as exc:
            print(f"Nepodařilo se poslat alert adminovi {admin['id']}: {exc}")


def _humanize_gap(gap: timedelta) -> str:
    minutes = int(gap.total_seconds() // 60)
    if minutes < 90:
        return f"{minutes} min"
    hours = minutes / 60
    if hours < 36:
        return f"{round(hours)} h"
    return f"{round(hours / 24)} d"


def record_heartbeat(db: SupabaseClient, now: datetime) -> None:
    """Records that the scraper actually ran, and - since it's driven by an
    external scheduler - alerts admins if we just woke up after a longer gap
    than a normal tick (the scheduler was down). Also pings an external
    healthcheck URL if HEALTHCHECK_URL is set, so a *total* outage (scheduler
    never fires) is caught from outside. All best-effort: heartbeat problems
    must never abort the real cron work."""
    try:
        rows = db.select("cron_heartbeat", {"select": "last_run_at", "limit": "1"})
        last = _parse_dt(rows[0]["last_run_at"]) if rows and rows[0].get("last_run_at") else None
        if last and now - last > HEARTBEAT_OUTAGE_THRESHOLD:
            _alert_all_admins(
                db,
                "⚠️ Scraper se probudil po výpadku",
                f"Naposledy běžel před {_humanize_gap(now - last)}. Zkontroluj, jestli něco neuteklo "
                "(publikace karty, bodování, notifikace).",
                "/admin/scraper-log",
            )
        if rows:
            db.update("cron_heartbeat", {"last_run_at": now.isoformat()}, {"id": "eq.1"})
        else:
            db.insert("cron_heartbeat", [{"id": 1, "last_run_at": now.isoformat()}])
    except Exception as exc:
        print(f"Heartbeat se nepodařilo zaznamenat: {exc}")

    healthcheck_url = os.environ.get("HEALTHCHECK_URL")
    if healthcheck_url:
        try:
            requests.get(healthcheck_url, timeout=10)
        except Exception as exc:
            print(f"Healthcheck ping selhal: {exc}")


def main() -> None:
    db = SupabaseClient()
    now = datetime.now(timezone.utc)
    record_heartbeat(db, now)
    auto_create_events(db, now)
    send_hype_notifications(db, now)
    publish_draft_events(db, now)
    import_new_cards(db, now)
    recheck_cards(db, now)
    refresh_odds(db, now)
    send_lock_reminders(db, now)
    send_lock_notifications(db, now)
    post_chat_topics(now)
    send_comment_notifications(db, now)
    check_results(db, now)
    recheck_completed_results(db, now)
    send_fotn_reminders(db, now)
    send_payout_settled_notifications(db, now)
    send_followup_notifications(db, now)
    send_season_wrap_warning(db, now)
    send_season_champion_notifications(db, now)


if __name__ == "__main__":
    main()
