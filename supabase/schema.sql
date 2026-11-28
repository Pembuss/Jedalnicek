-- PeZe: databázová schéma. Spustite v Supabase: SQL Editor → New query → vložiť → Run.
-- Bezpečne sa dá spustiť opakovane.

-- Domácnosť: jeden riadok na správcu, celý stav aplikácie je v `data` (JSON).
create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null unique default auth.uid() references auth.users (id) on delete cascade,
  data jsonb not null default '{}'::jsonb,
  rev bigint not null default 1,
  updated_at timestamptz not null default now()
);

-- Pripomienky: týždenný rozpis, ktorý klient pošle, a server z neho rozosiela push.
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

-- Správcovia (môžu vytvárať a mazať používateľov cez funkciu admin-users). Číta a píše len server.
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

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

-- Zabezpečenie na úrovni riadkov: každý vidí len svoje údaje.
alter table public.households enable row level security;
alter table public.reminders  enable row level security;
alter table public.push_subs  enable row level security;
alter table public.push_sent  enable row level security;

drop policy if exists households_own on public.households;
create policy households_own on public.households for all to authenticated
  using (owner = auth.uid()) with check (owner = auth.uid());

drop policy if exists reminders_own on public.reminders;
create policy reminders_own on public.reminders for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists push_subs_own on public.push_subs;
create policy push_subs_own on public.push_subs for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- push_sent nemá žiadnu politiku: pre prihlásených používateľov je úplne zatvorená.
revoke all on public.push_sent from anon, authenticated;
revoke all on public.households, public.reminders, public.push_subs from anon;
grant select, insert, update, delete on public.households, public.reminders, public.push_subs to authenticated;
