-- CZN Rules Matchmaker — Supabase schema
-- Run this once in the Supabase SQL editor, then restart the app with the
-- env vars from .env.example.
--
-- Secure setup: include SUPABASE_SECRET_KEY (or SUPABASE_SERVICE_ROLE_KEY).
-- If you only have a publishable key, run schema-publishable.sql afterwards.

create table if not exists public.rooms (
  code        text primary key,
  state       jsonb not null,
  version     integer not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists public.room_secrets (
  code      text primary key references public.rooms(code) on delete cascade,
  p1_token  text,
  p2_token  text,
  -- hidden blind-ban selections (only used while a blind phase is running)
  blind     jsonb
);

-- Existing deployments: add the column if this schema was run before the
-- blind-ban feature existed.
alter table public.room_secrets add column if not exists blind jsonb;

create index if not exists rooms_updated_at_idx on public.rooms (updated_at desc);

-- The public state of a room can be read by anyone (needed for Supabase
-- Realtime postgres_changes). It contains no secrets.
alter table public.rooms enable row level security;

drop policy if exists "rooms are publicly readable" on public.rooms;
create policy "rooms are publicly readable"
  on public.rooms for select
  using (true);

-- room_secrets has RLS enabled and NO policies: only the secret key /
-- service role (used by the Next.js API routes) can read or write it.
alter table public.room_secrets enable row level security;

-- Stream room updates to subscribed clients.
do $$
begin
  alter publication supabase_realtime add table public.rooms;
exception
  when duplicate_object then null;
  when undefined_object then null;
end $$;

-- Optional housekeeping: call delete_old_rooms() from a cron job (pg_cron) to
-- drop rooms that have not been touched in a day.
create or replace function public.delete_old_rooms()
returns void
language sql
security definer
set search_path = public
as $$
  delete from public.rooms where updated_at < now() - interval '1 day';
$$;
