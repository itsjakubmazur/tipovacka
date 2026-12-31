-- Anketa připnutá nahoře v kecárně. Zakládá ji admin, hlasuje každý jednou
-- a hlas může změnit, dokud ji admin neukončí. Připnutá je vždy nejvýš jedna.
create table public.chat_polls (
  id uuid primary key default gen_random_uuid(),
  question text not null check (char_length(question) between 1 and 140),
  options text[] not null check (cardinality(options) between 2 and 10),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  -- hlasování skončilo, výsledek zůstává viset
  closed_at timestamptz,
  -- pryč z kecárny
  unpinned_at timestamptz
);

create unique index chat_polls_one_pinned on public.chat_polls ((true)) where unpinned_at is null;

create table public.chat_poll_votes (
  poll_id uuid not null references public.chat_polls(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  -- pořadí v chat_polls.options, od nuly; možnosti se po založení nemění
  option_index integer not null,
  created_at timestamptz not null default now(),
  primary key (poll_id, user_id)
);

alter table public.chat_polls enable row level security;
alter table public.chat_poll_votes enable row level security;

create policy chat_polls_select on public.chat_polls
  for select using (auth.uid() is not null);
create policy chat_polls_update_admin on public.chat_polls
  for update using (exists (select 1 from public.profiles where id = auth.uid() and is_admin))
  with check (exists (select 1 from public.profiles where id = auth.uid() and is_admin));

-- Otázku ani možnosti nejde přepsat pod rukama těm, kdo už hlasovali.
revoke insert, update, delete, truncate on public.chat_polls from anon, authenticated;
grant update (closed_at, unpinned_at) on public.chat_polls to authenticated;

create policy chat_poll_votes_select on public.chat_poll_votes
  for select using (auth.uid() is not null);

create function public.chat_poll_accepts(p_poll_id uuid, p_option integer)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.chat_polls
    where id = p_poll_id
      and closed_at is null
      and unpinned_at is null
      and p_option between 0 and cardinality(options) - 1
  );
$$;
revoke execute on function public.chat_poll_accepts(uuid, integer) from public, anon;
grant execute on function public.chat_poll_accepts(uuid, integer) to authenticated, service_role;

create policy chat_poll_votes_insert_own on public.chat_poll_votes
  for insert with check (auth.uid() = user_id and public.chat_poll_accepts(poll_id, option_index));
-- using hlídá i starou podobu řádku: z ukončené ankety se hlas nedá přenést jinam
create policy chat_poll_votes_update_own on public.chat_poll_votes
  for update using (auth.uid() = user_id and public.chat_poll_accepts(poll_id, option_index))
  with check (auth.uid() = user_id and public.chat_poll_accepts(poll_id, option_index));

-- Založí anketu, odepne předchozí a dá o tom vědět zprávou v kecárně.
-- Upozornění pak rozešle cron stejně jako u ostatních zpráv (topic_key).
create function public.create_chat_poll(p_question text, p_options text[])
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  cleaned text[];
  new_id uuid;
begin
  if not exists (select 1 from public.profiles where id = auth.uid() and is_admin) then
    raise exception 'not authorized';
  end if;
  select array_agg(trim(o) order by n) into cleaned
  from unnest(p_options) with ordinality as t(o, n)
  where trim(o) <> '';
  if exists (select 1 from unnest(cleaned) o where char_length(o) > 60) then
    raise exception 'option too long';
  end if;
  if coalesce(cardinality(cleaned), 0) not between 2 and 10 then
    raise exception 'poll needs 2 to 10 options';
  end if;

  update public.chat_polls set unpinned_at = now() where unpinned_at is null;
  insert into public.chat_polls (question, options, created_by)
  values (trim(p_question), cleaned, auth.uid())
  returning id into new_id;

  insert into public.event_comments (body, is_system, topic_key)
  values ('Nová anketa: ' || trim(p_question), true, 'poll:' || new_id);
  return new_id;
end;
$$;
revoke execute on function public.create_chat_poll(text, text[]) from public, anon;
grant execute on function public.create_chat_poll(text, text[]) to authenticated, service_role;

alter publication supabase_realtime add table public.chat_polls, public.chat_poll_votes;
