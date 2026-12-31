/** A small made-up season for the end-to-end tests: 15 tippers, five finished
 * galas and one coming up. No real names, tips or accounts. */

import { existsSync, readFileSync } from "node:fs";

const DAY = 86_400_000;
const uuid = (kind, n) => `${kind}0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const iso = (ms) => new Date(ms).toISOString();

export const ME = uuid("a", 1);
export const OPEN_EVENT = uuid("e", 101);
export const LAST_EVENT = uuid("e", 100);

const NICKS = [
  "Tester", "Hák", "Kimura", "Bulldog", "Pařez", "Zvon", "Lokty", "Gilotina",
  "Knedlík", "Sprawl", "Kladivo", "Tygr z Garáže", "Rohový", "Levačka", "Hrdlička",
];
const FIGHTERS = [
  "Adam Novák", "Boris Kříž", "Cyril Ryšavý", "Daniel Žák", "Emil Šťastný", "Filip Dvořáček",
  "Gustav Hájek", "Hynek Černý", "Ivan Řezník", "Josef Malý", "Karel Vlk", "Libor Beneš",
];
const METHODS = ["KO/TKO", "SUBMISSION", "DECISION"];

/** state: "draft" | "open" | "unpaid" | "revoked" | "live" | "done" - where the coming gala
 * stands. It is paid for in advance and everyone has paid, except the tester in "unpaid" (not
 * yet) and "revoked" (the treasurer did not find it). The older galas are settled afterwards. */
export function createDb(state = "open") {
  const now = Date.now();
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const profiles = NICKS.map((nickname, i) => ({
    id: uuid("a", i + 1),
    nickname,
    is_admin: i === 0,
    // an ordinary tipper where the point is paying: the treasurer pays nobody
    is_superadmin: i === 0 && state !== "unpaid" && state !== "revoked",
    notify_fight_results: true,
    notify_reminders: true,
    notify_card_updates: true,
    notify_comments: true,
    standalone_seen_at: null,
    onboarded_at: iso(now),
  }));

  const fighters = FIGHTERS.map((name, i) => ({
    id: uuid("f", i + 1),
    oktagon_fighter_id: 1000 + i,
    name,
    nickname: i % 3 === 0 ? "Kladivo" : null,
    photo_url: null,
    fight_card_photo_url: null,
    bio: "Postojář s dlouhým dosahem, který rád tlačí dopředu.",
    record: `${10 + i}-${i % 5}-0`,
    oktagon_rank: i < 4 ? String(i + 1) : null,
    oktagon_rank_change: null,
    oktagon_slug: null,
    weight_kg: 77,
    height_cm: 175 + i,
    birth_date: `199${i % 10}-05-12`,
    nationality: "Česko",
    flag_code: null,
    is_tba: false,
    search_name: name.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase(),
  }));

  // For judging the design by eye: E2E_FACES points at a saved fight card from
  // the public OKTAGON API, and the made-up fighters borrow its faces. Tests
  // run without it.
  const facesFile = process.env.E2E_FACES;
  const faces = facesFile && existsSync(facesFile) ? JSON.parse(readFileSync(facesFile, "utf8")) : null;
  if (faces) {
    const people = faces.fights.flatMap((f) => [f.fighter_a, f.fighter_b]).filter((f) => f.photo_url && !f.is_tba);
    fighters.forEach((fighter, i) => {
      const face = people[i % people.length];
      Object.assign(fighter, face, { search_name: face.name.toLowerCase() });
    });
  }

  const events = [];
  const fights = [];
  const predictions = [];
  const bold_picks = [];
  const bonus_predictions = [];
  const event_leaderboard = [];

  // The season the finished galas belong to is always "last December and
  // before", so the first champion exists and the next gala opens season two.
  const seasonEnd = Date.UTC(2026, 11, 28, 18);
  const seasonTwo = Date.UTC(2027, 0, 16, 18);
  const openAt = Math.max(now, seasonTwo) + { draft: 14, open: 5, unpaid: 5, revoked: 5, live: 0, done: 0 }[state] * DAY;
  const lockAt = { live: now - 3_600_000, done: now - 6 * 3_600_000 }[state] ?? openAt;

  function addGala(number, date, status, tippers, lock = date) {
    const id = uuid("e", number);
    const graded = status === "completed";
    const event = {
      id,
      number,
      name: `OKTAGON ${number}`,
      subtitle: number === 101 ? "Praha" : null,
      event_date: iso(date),
      location: "O2 arena, Hlavní město Praha",
      status,
      lock_at: iso(lock),
      image_url: faces?.covers["101"] ?? null,
      actual_fotn_fight_id: null,
      payouts_enabled: true,
      prepaid: number > 100,
      // the older galas were cheaper
      startovne_czk: number > 100 ? 70 : 50,
      payout_sent_to: null,
      payout_sent_at: null,
      is_archive: false,
      watch_party_enabled: false,
      watch_party_starts_at: null,
      watch_party_note: null,
    };
    events.push(event);
    const card = [];
    for (let i = 0; i < 6; i++) {
      const a = fighters[(number + i * 2) % 12];
      const b = fighters[(number + i * 2 + 1) % 12];
      const done = graded || (status === "locked" && i < 2);
      const method = METHODS[Math.floor(random() * 3)];
      card.push({
        id: uuid("b", number * 100 + i),
        event_id: id,
        weight_class: "WELTERWEIGHT",
        is_title_fight: i === 5,
        is_main_event: i === 5,
        card_order: i + 1,
        card_segment: i < 2 ? "prelims" : "main_card",
        rounds: i === 5 ? 5 : 3,
        status: done ? "completed" : "scheduled",
        fighter_a_id: a.id,
        fighter_b_id: b.id,
        winner_fighter_id: done ? (random() < 0.6 ? a.id : b.id) : null,
        method: done ? method : null,
        result_round: done && method !== "DECISION" ? 1 + Math.floor(random() * 3) : null,
        result_time: done ? "2:31" : null,
        odds_fighter_a: 1.5,
        odds_fighter_b: 2.5,
        preview: faces ? (faces.fights[i]?.preview ?? null) : null,
        weigh_in_a_kg: faces ? 77.1 : null,
        weigh_in_b_kg: faces ? 76.8 : null,
        fighter_a: a,
        fighter_b: b,
        events: event,
      });
    }
    fights.push(...card);
    if (graded) event.actual_fotn_fight_id = card[5].id;

    for (const user of tippers) {
      let points = 0;
      let correct = 0;
      const createdAt = iso(date - 3 * 3_600_000 - Math.floor(random() * 1e7));
      for (const fight of card) {
        const winner = random() < 0.6 ? fight.fighter_a_id : fight.fighter_b_id;
        const method = METHODS[Math.floor(random() * 3)];
        const round = method === "DECISION" ? null : 1 + Math.floor(random() * 3);
        let scored = null;
        if (fight.status === "completed") {
          const hit = winner === fight.winner_fighter_id;
          scored = hit ? 1 + (method === fight.method) + (round === fight.result_round) : 0;
          points += scored * (fight === card[4] ? 2 : 1);
          if (hit) correct += 1;
        }
        predictions.push({
          id: `${user.id}-${fight.id}`,
          user_id: user.id,
          fight_id: fight.id,
          predicted_winner_id: winner,
          predicted_method: method,
          predicted_round: round,
          points: scored,
          created_at: createdAt,
          updated_at: createdAt,
          fights: fight,
          profiles: { nickname: user.nickname },
        });
      }
      bold_picks.push({
        id: `bold-${user.id}-${id}`,
        user_id: user.id,
        event_id: id,
        fight_id: card[4].id,
        profiles: { nickname: user.nickname },
      });
      bonus_predictions.push({
        user_id: user.id,
        event_id: id,
        predicted_fotn_fight_id: card[5].id,
        points: graded ? 2 : null,
        created_at: createdAt,
        profiles: { nickname: user.nickname },
      });
      event_leaderboard.push({
        event_id: id,
        user_id: user.id,
        nickname: user.nickname,
        points: points + (graded ? 2 : 0),
        fights_scored: card.filter((f) => f.status === "completed").length,
        fights_completed: card.filter((f) => f.status === "completed").length,
        total_fights: 6,
        fights_correct_winner: correct,
        perfect_card: correct === 6,
        earliest_prediction_at: createdAt,
      });
    }
  }

  for (let i = 0; i < 5; i++) {
    addGala(96 + i, seasonEnd - (4 - i) * 30 * DAY, "completed", profiles.slice(0, 15 - (i % 3)));
  }
  const nextStatus = { draft: "draft", open: "upcoming", unpaid: "upcoming", revoked: "upcoming", live: "locked", done: "completed" }[state];
  // before the lock only the others have tipped, so the tests start clean
  addGala(101, openAt, nextStatus, state === "live" || state === "done" ? profiles : [], lockAt);
  addGala(102, openAt + 40 * DAY, "draft", []);
  events.push({
    ...events[0], id: uuid("e", 40), number: 40, name: "OKTAGON 40", is_archive: true,
    subtitle: null, event_date: "2023-03-04T18:00:00Z", lock_at: null, status: "completed",
  });

  const seasons = new Map();
  for (const row of event_leaderboard) {
    const event = events.find((e) => e.id === row.event_id);
    const key = `${new Date(event.event_date).getUTCFullYear()}|${row.user_id}`;
    const total = seasons.get(key) ?? {
      season: new Date(event.event_date).getUTCFullYear(), user_id: row.user_id, nickname: row.nickname,
      points: 0, fights_correct_winner: 0, perfect_cards: 0, events_played: 0,
      earliest_prediction_at: row.earliest_prediction_at, group_id: uuid("c", 1),
    };
    total.points += row.points;
    total.fights_correct_winner += row.fights_correct_winner;
    total.perfect_cards += Number(row.perfect_card);
    total.events_played += 1;
    seasons.set(key, total);
  }

  const history = [];
  for (const fight of fights.filter((f) => f.status === "completed")) {
    for (const [me, other] of [[fight.fighter_a, fight.fighter_b], [fight.fighter_b, fight.fighter_a]]) {
      const event = events.find((e) => e.id === fight.event_id);
      history.push({
        fighter_id: me.id, oktagon_fight_id: history.length + 1, event_date: event.event_date,
        event_label: event.name, event_number: event.number, opponent_name: other.name,
        opponent_fighter_id: other.id, opponent_oktagon_fighter_id: other.oktagon_fighter_id,
        opponent_slug: null, opponent_photo_url: null,
        outcome: fight.winner_fighter_id === me.id ? "win" : "loss",
        result_type: { "KO/TKO": "KO", SUBMISSION: "SUB", DECISION: "DEC" }[fight.method],
        end_round: fight.result_round ?? 3, end_time: "2:31", title_fight: fight.is_title_fight,
        weight_class: fight.weight_class, fighters: me,
      });
    }
  }

  // what the tracking system logged; one gala has none, like the old ones
  const fight_stats = fights.filter((f) => f.status === "completed" && f.event_id !== uuid("e", 96)).map((f) => {
    const side = (key) => {
      const hits = 20 + Math.floor(random() * 80);
      const attempts = Math.floor(random() * 6);
      return {
        [`fighter_${key}_hits`]: hits,
        [`fighter_${key}_significant_hits`]: Math.floor(hits * random()),
        [`fighter_${key}_takedowns`]: Math.floor(attempts * random()),
        [`fighter_${key}_takedown_attempts`]: attempts,
        [`fighter_${key}_submission_attempts`]: Math.floor(random() * 3),
        [`fighter_${key}_targets`]: { head: Math.floor(hits * 0.6), body: Math.floor(hits * 0.25), legs: Math.floor(hits * 0.15) },
      };
    };
    return { fight_id: f.id, ...side("a"), ...side("b"), rounds: [] };
  });

  return {
    profiles, fighters, events, fights, predictions, bold_picks, bonus_predictions, event_leaderboard,
    season_leaderboard: [...seasons.values()],
    duel_points: [],
    group_season_leaderboard: [...seasons.values()].filter((r) => Number(r.user_id.slice(-2)) < 7),
    fighter_oktagon_fights: history,
    event_fight_counts: events.map((e) => ({
      event_id: e.id, fight_count: fights.filter((f) => f.event_id === e.id).length,
    })),
    groups: [{ id: uuid("c", 1), name: "Rejdošova garáž", invite_code: "TEST01" }],
    group_members: profiles.slice(0, 7).map((p) => ({
      group_id: uuid("c", 1), user_id: p.id, profiles: { nickname: p.nickname },
      groups: { id: uuid("c", 1), name: "Rejdošova garáž" },
    })),
    event_comments: chat(profiles, now),
    chat_polls: [],
    chat_poll_votes: [],
    push_subscriptions: [0, 1, 1, 2].map((i, n) => ({ id: uuid("9", n), user_id: profiles[i].id, endpoint: `https://web.push.apple.com/${n}` })),
    event_payouts: profiles.flatMap((p, i) => {
      if (i === 0 && state === "unpaid") return [];
      const revoked = i === 0 && state === "revoked";
      return [{ event_id: OPEN_EVENT, user_id: p.id, paid: !revoked, paid_at: iso(now), revoked_at: revoked ? iso(now) : null }];
    }),
    fight_stats, client_errors: [], cron_heartbeat: [], scraper_runs: [], push_log: [],
    fight_poll_votes: [], event_comment_reactions: [], watch_party_rsvps: [], profile_bank_accounts: [],
    event_user_tip_counts: [],
  };
}

/** A few days in the shared kecárna, topics from the app included. */
function chat(profiles, now) {
  const line = (n, minutesAgo, author, body, extra = {}) => ({
    id: uuid("d", n), event_id: null, user_id: author === null ? null : profiles[author].id, body,
    created_at: iso(now - minutesAgo * 60_000), is_system: author === null, gif_url: null, topic_key: null,
    reply_to: null, mentions: [], profiles: author === null ? null : { nickname: profiles[author].nickname },
    event_comment_reactions: [], ...extra,
  });
  return [
    line(1, 2900, 1, "To byl zápas!"),
    line(2, 2890, 2, "Říkal jsem to, že to nedojde do třetího kola. Příště si vsadím víc."),
    line(3, 1500, null, `Souboje na OKTAGON 102 jsou vylosované. ${profiles[0].nickname} vs ${profiles[3].nickname}, ${profiles[1].nickname} vs ${profiles[2].nickname}.`, { topic_key: "duels:test", event_id: LAST_EVENT }),
    line(4, 1490, 3, `@${profiles[0].nickname} máš se na co těšit`, { mentions: [profiles[0].id] }),
    line(5, 1480, 0, "Uvidíme, kdo se bude smát naposled"),
    line(6, 60, 1, "Kdo jde na galavečer do haly?", { event_comment_reactions: [{ id: uuid("e", 1), user_id: profiles[2].id, emoji: "🔥" }, { id: uuid("e", 2), user_id: profiles[0].id, emoji: "🔥" }] }),
    line(7, 55, 1, "Beru auto, dvě místa volný"),
    line(8, 40, 2, "Jedu s tebou", { reply_to: uuid("d", 7) }),
  ];
}
