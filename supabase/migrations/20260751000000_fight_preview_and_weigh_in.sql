-- Popis zápasu a navážené váhy z karty OKTAGON API (`description`,
-- `fighter1WeightKg` / `fighter2WeightKg`). Jen k zobrazení, do bodování
-- nevstupují.
--
-- Váha patří k zápasu, ne k bojovníkovi: `fighters.weight_kg` je limit jeho
-- divize, tohle je číslo z váhy den před galavečerem.
alter table public.fights
  add column if not exists preview text,
  add column if not exists weigh_in_a_kg numeric(5, 2),
  add column if not exists weigh_in_b_kg numeric(5, 2);

comment on column public.fights.preview is
  'Český popis zápasu od OKTAGONu, čistý text, odstavce oddělené prázdným řádkem.';
comment on column public.fights.weigh_in_a_kg is 'Navážená váha bojovníka A v kg.';
comment on column public.fights.weigh_in_b_kg is 'Navážená váha bojovníka B v kg.';
