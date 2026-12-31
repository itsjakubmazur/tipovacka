-- Startovné předem: platí se před galavečerem na jeden účet a teprve
-- potom jde tipovat. Po vyhodnocení pokladník (superadmin) pošle celý bank
-- vítězi.
--
-- Odkliknutí "Zaplatil/a jsem" je na poctivost - žádná banka se neptá. Databáze
-- hlídá jen dvě věci: bez odkliknutí se netipuje a nezapočítává, a platbu,
-- kterou pokladník zrušil, si hráč nemůže vrátit sám.

alter table public.events
  -- false: po staru, každý po galavečeru platí rovnou vítězi
  -- kolik se u tohohle galavečera platí; zvýšení se starých netýká
  add column startovne_czk integer not null default 50 check (startovne_czk between 1 and 10000),
  add column prepaid boolean not null default false,
  -- komu a kdy pokladník výhru poslal; "komu" proto, že opravený výsledek
  -- může vítěze změnit i zpětně
  add column payout_sent_at timestamptz,
  add column payout_sent_to uuid references public.profiles(id) on delete set null;

alter table public.events alter column prepaid set default true;
-- nové galavečery si částku berou z nastavení, viz trigger níž
alter table public.events alter column startovne_czk drop default;

-- Rozjetým galavečerům se pravidla uprostřed tipování nemění.
update public.events e
set prepaid = true
where not e.is_archive
  and e.status in ('draft', 'upcoming')
  and (e.lock_at is null or e.lock_at > now())
  and not exists (
    select 1 from public.predictions pr
    join public.fights f on f.id = pr.fight_id
    where f.event_id = e.id
  );

-- pokladník platbu na účtu nenašel
alter table public.event_payouts add column revoked_at timestamptz;

-- =========================================================
-- Smí tenhle hráč tipovat tenhle galavečer?
-- =========================================================
create function public.startovne_ok(p_event_id uuid, p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not exists (
    select 1 from public.events e
    where e.id = p_event_id
      and e.payouts_enabled
      and e.prepaid
      and not exists (
        select 1 from public.event_payouts ep
        where ep.event_id = e.id and ep.user_id = p_user_id and ep.paid
      )
  );
$$;

-- "restrictive" se přidává ke stávajícím pravidlům (vlastní tip, před
-- uzávěrkou), nenahrazuje je. Mazat vlastní tip jde dál vždycky.
create policy predictions_insert_paid on public.predictions
  as restrictive for insert with check (
    public.startovne_ok((select f.event_id from public.fights f where f.id = fight_id), user_id)
  );
create policy predictions_update_paid on public.predictions
  as restrictive for update using (true) with check (
    public.startovne_ok((select f.event_id from public.fights f where f.id = fight_id), user_id)
  );
create policy bonus_predictions_insert_paid on public.bonus_predictions
  as restrictive for insert with check (public.startovne_ok(event_id, user_id));
create policy bonus_predictions_update_paid on public.bonus_predictions
  as restrictive for update using (true) with check (public.startovne_ok(event_id, user_id));
create policy bold_picks_insert_paid on public.bold_picks
  as restrictive for insert with check (public.startovne_ok(event_id, user_id));
create policy bold_picks_update_paid on public.bold_picks
  as restrictive for update using (true) with check (public.startovne_ok(event_id, user_id));

-- =========================================================
-- Kdo smí co odškrtnout
-- =========================================================
create function public.guard_event_payouts()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  ev public.events;
begin
  if tg_op = 'UPDATE'
     and (new.event_id is distinct from old.event_id or new.user_id is distinct from old.user_id) then
    raise exception 'payout keys cannot be changed';
  end if;

  if auth.role() is distinct from 'authenticated'
     or exists (select 1 from public.profiles where id = auth.uid() and is_superadmin) then
    return new;
  end if;

  select * into ev from public.events where id = new.event_id;
  if not (ev.prepaid and ev.payouts_enabled) then
    new.revoked_at := case when tg_op = 'UPDATE' then old.revoked_at end;
    return new;
  end if;

  if tg_op = 'UPDATE' and old.revoked_at is not null then
    raise exception 'startovne revoked';
  end if;
  if not new.paid or new.revoked_at is not null then
    raise exception 'startovne can only be confirmed';
  end if;
  if ev.status = 'completed' or (ev.lock_at is not null and now() >= ev.lock_at) then
    raise exception 'event is locked';
  end if;
  return new;
end;
$$;

create trigger guard_event_payouts
  before insert or update on public.event_payouts
  for each row execute function public.guard_event_payouts();

-- =========================================================
-- Kolik a na jaký účet se posílá
-- =========================================================
insert into public.app_settings (key, value) values ('startovne_czk', '50')
on conflict (key) do nothing;

-- Výchozí je účet superadmina z profilu, pokud je superadmin jen jeden. Změnit
-- jde v adminu.
insert into public.app_settings (key, value)
select 'startovne_account', pba.bank_account
from public.profile_bank_accounts pba
join public.profiles p on p.id = pba.user_id
where p.is_superadmin
  and (select count(*) from public.profiles where is_superadmin) = 1
on conflict (key) do nothing;

create function public.startovne_account()
returns text
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'not authorized';
  end if;
  return (select value from public.app_settings where key = 'startovne_account');
end;
$$;

create function public.startovne_czk()
returns integer
language sql
stable
security definer
set search_path = public
as $$
  select coalesce((select value::integer from public.app_settings where key = 'startovne_czk'), 50);
$$;

create function public.events_default_startovne()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  new.startovne_czk := coalesce(new.startovne_czk, public.startovne_czk());
  return new;
end;
$$;

create trigger events_default_startovne
  before insert on public.events
  for each row execute function public.events_default_startovne();

-- Nová částka platí pro všechno, co teprve bude. Kde už někdo zaplatil, tam
-- zůstává původní: dva hráči na jednom galavečeru nesmí platit různě.
create function public.admin_set_startovne(new_account text, new_czk integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_superadmin) then
    raise exception 'not authorized';
  end if;
  if new_czk is null or new_czk not between 1 and 10000 then
    raise exception 'startovne out of range';
  end if;
  insert into public.app_settings (key, value, updated_at)
  values ('startovne_account', trim(new_account), now()), ('startovne_czk', new_czk::text, now())
  on conflict (key) do update set value = excluded.value, updated_at = now();

  update public.events e
  set startovne_czk = new_czk
  where e.prepaid
    and not e.is_archive
    and e.status in ('draft', 'upcoming')
    and (e.lock_at is null or e.lock_at > now())
    and e.startovne_czk <> new_czk
    and not exists (select 1 from public.event_payouts ep where ep.event_id = e.id and ep.paid);
end;
$$;

revoke execute on function public.startovne_czk() from public, anon;
grant execute on function public.startovne_czk() to authenticated, service_role;
revoke execute on function public.startovne_account() from public, anon;
revoke execute on function public.admin_set_startovne(text, integer) from public, anon;
grant execute on function public.startovne_account() to authenticated;
grant execute on function public.admin_set_startovne(text, integer) to authenticated;

-- Účet vítěze: po staru ho potřebují všichni, u startovného předem jen
-- pokladník, který výhru posílá.
create or replace function public.event_winner_bank_account(p_event_id uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  acct text;
begin
  if auth.uid() is null then
    raise exception 'not authorized';
  end if;

  select pba.bank_account into acct
  from public.event_leaderboard el
  join public.events e on e.id = el.event_id
  left join public.profile_bank_accounts pba on pba.user_id = el.user_id
  where el.event_id = p_event_id
    and e.status = 'completed'
    and e.payouts_enabled
    and (
      not e.prepaid
      or exists (select 1 from public.profiles where id = auth.uid() and is_superadmin)
    )
  order by
    el.points desc,
    el.fights_correct_winner desc,
    el.perfect_card desc,
    el.earliest_prediction_at asc nulls last
  limit 1;

  return acct;
end;
$$;

-- =========================================================
-- Žebříček počítá jen zaplacené
-- =========================================================
-- Stejný pohled jako v 20260721, navíc poslední řádek. Sezóna i skupiny z něj
-- čtou, takže platí i pro ně.
create or replace view public.event_leaderboard with (security_invoker = true) as
with regular as (
  select
    f.event_id,
    pr.user_id,
    sum(pr.points * case when bp.id is not null then 2 else 1 end) as points,
    count(pr.points) as fights_scored,
    count(*) filter (where pr.points >= 1) as fights_correct_winner,
    min(pr.created_at) as earliest_prediction_at
  from public.predictions pr
  join public.fights f on f.id = pr.fight_id
  left join public.bold_picks bp
    on bp.fight_id = pr.fight_id and bp.user_id = pr.user_id
  where f.status not in ('cancelled', 'no_contest')
  group by f.event_id, pr.user_id
),
bonus as (
  select event_id, user_id, points, created_at from public.bonus_predictions
),
event_totals as (
  select
    event_id,
    count(*) filter (where status not in ('cancelled', 'no_contest')) as total_fights,
    count(*) filter (where status = 'completed') as fights_completed
  from public.fights
  group by event_id
),
joined as (
  select
    coalesce(regular.event_id, bonus.event_id) as event_id,
    coalesce(regular.user_id, bonus.user_id) as user_id,
    coalesce(regular.points, 0) as regular_points,
    coalesce(bonus.points, 0) as bonus_points,
    coalesce(regular.fights_scored, 0) as fights_scored,
    coalesce(regular.fights_correct_winner, 0) as fights_correct_winner,
    least(regular.earliest_prediction_at, bonus.created_at) as earliest_prediction_at
  from regular
  full outer join bonus on bonus.event_id = regular.event_id and bonus.user_id = regular.user_id
)
select
  joined.event_id,
  joined.user_id,
  p.nickname,
  joined.regular_points + joined.bonus_points
    + case
        when et.total_fights > 0
         and et.fights_completed = et.total_fights
         and joined.fights_scored = et.total_fights
         and joined.fights_correct_winner = et.total_fights
        then 5
        else 0
      end as points,
  joined.fights_scored,
  et.fights_completed,
  (
    et.total_fights > 0
    and et.fights_completed = et.total_fights
    and joined.fights_scored = et.total_fights
    and joined.fights_correct_winner = et.total_fights
  ) as perfect_card,
  joined.fights_correct_winner,
  joined.earliest_prediction_at
from joined
join public.profiles p on p.id = joined.user_id
join event_totals et on et.event_id = joined.event_id
where public.startovne_ok(joined.event_id, joined.user_id);
