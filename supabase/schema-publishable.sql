-- Optional: publishable-key-only mode
--
-- Run this AFTER schema.sql only if you are not setting a server-side secret
-- key (SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY).
--
-- WARNING: this opens `rooms` and `room_secrets` to anyone holding the
-- publishable/anon key, so players could read each other's room tokens and
-- write to rooms directly. Prefer a secret key in production.
--
-- The app tries the secret key first, so leaving these policies in place does
-- not affect a secret-key deployment — but removing them is still best.

-- rooms: the public schema already grants SELECT; add writes for the API.
drop policy if exists "publishable can create rooms" on public.rooms;
create policy "publishable can create rooms"
  on public.rooms for insert to anon, authenticated
  with check (true);

drop policy if exists "publishable can update rooms" on public.rooms;
create policy "publishable can update rooms"
  on public.rooms for update to anon, authenticated
  using (true) with check (true);

-- room_secrets: the server needs to read/write player tokens.
drop policy if exists "publishable can read secrets" on public.room_secrets;
create policy "publishable can read secrets"
  on public.room_secrets for select to anon, authenticated
  using (true);

drop policy if exists "publishable can create secrets" on public.room_secrets;
create policy "publishable can create secrets"
  on public.room_secrets for insert to anon, authenticated
  with check (true);

drop policy if exists "publishable can update secrets" on public.room_secrets;
create policy "publishable can update secrets"
  on public.room_secrets for update to anon, authenticated
  using (true) with check (true);
