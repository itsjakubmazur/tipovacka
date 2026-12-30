-- Bonus za souboje: výhra +2, remíza +1 do sezónní tabulky.
--
-- Los i výsledek počítá appka (src/lib/rivalry.ts), sem ukládá jen body:
-- srovnává je při každém běhu scraperu, takže opravený výsledek opraví i bonus.
-- Do event_leaderboard nepatří - pořadí galavečera, startovné ani virtuální pás
-- souboje neovlivňují.
create table public.duel_points (
  event_id uuid not null references public.events(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  points smallint not null check (points in (1, 2)),
  primary key (event_id, user_id)
);

alter table public.duel_points enable row level security;
revoke all on public.duel_points from anon, authenticated;
grant select on public.duel_points to authenticated;
grant all on public.duel_points to service_role;
create policy duel_points_select on public.duel_points for select to authenticated using (true);

-- security_invoker se musí zopakovat: "create or replace view" ho jinak zahodí.
create or replace view public.season_leaderboard with (security_invoker = true) as
select
  extract(year from e.event_date)::int as season,
  el.user_id,
  el.nickname,
  sum(el.points + coalesce(dp.points, 0))::bigint as points,
  sum(el.fights_correct_winner)::bigint as fights_correct_winner,
  count(*) filter (where el.perfect_card) as perfect_cards,
  min(el.earliest_prediction_at) as earliest_prediction_at,
  (count(*) filter (where e.status = 'completed'))::int as events_played,
  coalesce(sum(dp.points), 0)::int as duel_points
from public.event_leaderboard el
join public.events e on e.id = el.event_id
left join public.duel_points dp on dp.event_id = el.event_id and dp.user_id = el.user_id
group by season, el.user_id, el.nickname;
