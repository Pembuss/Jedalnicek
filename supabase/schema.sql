-- PeZe: databázová schéma (jedna spoločná domácnosť pre viac používateľov).
-- Spustite v Supabase: SQL Editor → New query → vložiť → Run. Bezpečne sa dá spustiť opakovane.
-- Poznámka: ak už existuje stará tabuľka `households` s stĺpcom `owner`, najprv ju zrušte:
--   drop table if exists public.households cascade;

-- Domácnosť: celý spoločný stav aplikácie je v `data` (JSON), `rev` slúži na kontrolu konfliktov.
create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  data jsonb not null default '{}'::jsonb,
  rev bigint not null default 1,
  updated_at timestamptz not null default now()
);

-- Členovia: každý používateľ patrí do jednej domácnosti. Vytvára ich len server (funkcia admin-users).
create table if not exists public.members (
  user_id uuid primary key references auth.users (id) on delete cascade,
  household_id uuid not null references public.households (id) on delete cascade
);

-- Správcovia (môžu vytvárať a mazať používateľov cez funkciu admin-users). Číta a píše len server.
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);

-- Pripomienky: týždenný rozpis, ktorý klient pošle, a server z neho rozosiela push (jeden na používateľa).
create table if not exists public.reminders (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  tz text not null default 'Europe/Bratislava',
  rules jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now()
);

-- Prihlásenia zariadení na push (jedno na zariadenie/prehliadač).
create table if not exists public.push_subs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

-- Evidencia odoslaných upozornení (aby sa jedno neposlalo dvakrát). Číta a píše len server.
create table if not exists public.push_sent (
  user_id uuid not null references auth.users (id) on delete cascade,
  rule_id text not null,
  d date not null,
  primary key (user_id, rule_id, d)
);

create or replace function public.peze_touch() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists households_touch on public.households;
create trigger households_touch before update on public.households
  for each row execute function public.peze_touch();
drop trigger if exists reminders_touch on public.reminders;
create trigger reminders_touch before update on public.reminders
  for each row execute function public.peze_touch();

-- Zabezpečenie na úrovni riadkov.
alter table public.households enable row level security;
alter table public.members    enable row level security;
alter table public.admins     enable row level security;
alter table public.reminders  enable row level security;
alter table public.push_subs  enable row level security;
alter table public.push_sent  enable row level security;

-- Domácnosť vidia a upravujú len jej členovia.
drop policy if exists households_member on public.households;
create policy households_member on public.households for all to authenticated
  using (id in (select household_id from public.members where user_id = auth.uid()))
  with check (id in (select household_id from public.members where user_id = auth.uid()));

drop policy if exists members_self on public.members;
create policy members_self on public.members for select to authenticated
  using (user_id = auth.uid());

drop policy if exists reminders_own on public.reminders;
create policy reminders_own on public.reminders for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists push_subs_own on public.push_subs;
create policy push_subs_own on public.push_subs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Oprávnenia: klient nesmie vytvárať ani mazať domácnosti a členov, admins a push_sent sú len pre server.
revoke all on public.households, public.members, public.admins, public.reminders, public.push_subs, public.push_sent from anon, authenticated;
grant select, update on public.households to authenticated;
grant select on public.members to authenticated;
grant select, insert, update, delete on public.reminders, public.push_subs to authenticated;
