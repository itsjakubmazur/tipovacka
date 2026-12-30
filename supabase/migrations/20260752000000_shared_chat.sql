-- Jedna společná kecárna místo chatu u každého galavečera.
--
-- Zprávy zůstávají ve stejné tabulce. event_id teď mají jen hlášky appky,
-- které se týkají konkrétního galavečera; co napíšou lidi, patří všem.
-- Starší verze appky otevřená v telefonu funguje dál: všechno nové je
-- nepovinné nebo má výchozí hodnotu.
--
-- notify_revalidate() se nemění: bez event_id jí vyjde prázdný tag a skončí.
alter table public.event_comments alter column event_id drop not null;
alter table public.event_comment_reactions alter column event_id drop not null;

alter table public.event_comments
  -- smazaná zpráva nesmí vzít s sebou odpovědi
  add column reply_to uuid references public.event_comments(id) on delete set null,
  -- koho zpráva zmiňuje; podle toho chodí upozornění
  add column mentions uuid[] not null default '{}',
  -- téma, které do kecárny hodila appka: každé jen jednou
  add column topic_key text unique;

alter table public.event_comments
  add constraint event_comments_mentions_limit check (cardinality(mentions) <= 20),
  add constraint event_comments_topic_is_system check (topic_key is null or is_system);

create index event_comments_created_idx on public.event_comments(created_at desc);
create index event_comments_reply_to_idx on public.event_comments(reply_to) where reply_to is not null;
