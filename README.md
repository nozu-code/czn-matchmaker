# CZN Rules Matchmaker

Two-player draft rooms for **Chaos Zero Nightmare** custom matches: random bans,
class/attribute bans, unit roulette and a Dota-style snake draft, with the full
40-unit released roster and art.

- **Zero setup mode** — `npm run dev` works out of the box (rooms stored on disk).
- **Production mode** — plug in Supabase for persistent rooms + realtime.
- No accounts. A room code and a secret token in `localStorage` is all it takes.

## Run it locally

```bash
npm install
npm run dev
```

Open http://localhost:3000, create a room, and open the invite link in a second
browser (or a private window) to join as player 2.

Without env vars rooms are stored in `.data/rooms/*.json` and clients poll every
3.5s. Great for playing on one machine or a LAN; not suitable for serverless
deploys.

## Supabase (recommended for real hosting)

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** and run [`supabase/schema.sql`](supabase/schema.sql).
3. Create `.env.local` with:
   - `SUPABASE_URL` — Project URL
   - `SUPABASE_PUBLISHABLE_KEY` — publishable key (safe to expose; Realtime
     needs it)
   - `SUPABASE_SECRET_KEY` — secret key, server only (recommended)
4. Restart `npm run dev`.

Legacy names also work: `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_ANON_KEY` / `SUPABASE_ANON_KEY`, and
`SUPABASE_SERVICE_ROLE_KEY`. See [`.env.example`](.env.example).

Now room rows live in Postgres, writes go through the Next.js API with optimistic
concurrency, and players get instant updates over Supabase Realtime (with polling
as a fallback). `rooms` is publicly readable so Realtime can stream it;
`room_secrets` (which holds the player tokens) has RLS on and no policies, so only
the secret/service-role key can touch it.

If you cannot provide a secret key, the app falls back to the publishable key and
you must also run [`supabase/schema-publishable.sql`](supabase/schema-publishable.sql).
That mode lets anyone with the publishable key read room tokens and write rooms,
so use it only for casual/testing deployments.

Deploy the repo to Vercel, add the same env vars, redeploy, done. Env var changes
only take effect on a new deployment.

### Deploying to Vercel

1. Push this folder to a GitHub/GitLab/Bitbucket repo.
2. In Vercel: **Add New → Project**, import the repo. The framework is detected
   as Next.js; keep the default build command (`npm run build`).
3. Add these env vars under **Settings → Environment Variables** for Production,
   Preview and Development:
   - `SUPABASE_URL`
   - `SUPABASE_PUBLISHABLE_KEY`
   - `SUPABASE_SECRET_KEY` (server only; preferred for secure writes)
4. Redeploy after adding or changing env vars — Vercel does **not** apply them to
   an existing deployment.
5. Deploy. Vercel gives you `https://<project>.vercel.app`.
6. Open the site, create a room, copy the invite link, and check it from a second
   browser or phone. Rooms should persist across deploys because they live in
   Supabase, not on disk.

To confirm which key the running deployment sees, open
`https://<project>.vercel.app/api/health`. It must show `"store":"supabase"` and
`"writesUse":"secret"`. If it shows `"writesUse":"publishable"`, the deployment
was built before `SUPABASE_SECRET_KEY` was added — redeploy it.

The Supabase project must be awake and the schema applied **before** the first
deploy — on Vercel the local file store cannot work (the filesystem is ephemeral
and not shared between serverless invocations), so rooms would disappear.

Optional: enable a daily cleanup in Supabase with `pg_cron`:

```sql
select cron.schedule('delete-old-rooms', '0 4 * * *', $$select public.delete_old_rooms()$$);
```

## How the rules engine works

Everything is one pure reducer in [`src/lib/draft.ts`](src/lib/draft.ts):

```
lobby → resolve random bans → ban turns ↔ pick turns → done
```

- **Random bans** are resolved server-side at match start: class bans remove whole
  classes, attribute bans remove whole attributes, unit bans remove individual
  units. Counts are clamped so there is always something left to draft.
- **Interactive draft** uses Dota snake order: 1-2-2-1-1-2. Host bans first.
- **Determinism** — every random draw is `hash(seed + ":" + cursor)`. The seed is
  shown in the room, so a match can be replayed/verified.
- **Turn timer** — the server stores `endsAt`. When it passes, the acting client
  (or the opponent) posts `timeout` and the server rolls a random legal unit.
- **Actions are validated server-side** (host-only settings, turn ownership,
  unit availability), then written with an optimistic version check and retried.

`src/app/api/rooms/[code]/action/route.ts` is the only mutating endpoint. It
requires the `x-player-token` header, which maps to `p1`/`p2` via `room_secrets`.

## Adding or editing units

- Roster: [`src/data/units.json`](src/data/units.json)
  (`id`, `slug`, `name`, `rarity`, `class`, `attribute`, `faction`, `image`).
- Art: drop `public/units/<id>.webp` and point `image` at `/units/<id>.webp`.

Classes and attributes are derived from the JSON, so the filters and random bans
pick up new values automatically. Units with a blank class are grouped under
“Unclassified”.

## Project layout

```
src/app/                 pages + API routes
src/components/          board, cards, rules editor, timer, results
src/lib/draft.ts         pure draft reducer (the whole game)
src/lib/rooms.ts         create/join/action orchestration + retries
src/lib/store.ts         Supabase store + zero-setup file store
src/lib/units.ts         roster helpers
supabase/schema.sql      tables, RLS, realtime publication
scripts/smoke.mjs        end-to-end API test (node scripts/smoke.mjs)
```

## Tests

```bash
npm run dev            # in one terminal
node scripts/smoke.mjs http://localhost:3000
```

Creates a room, joins, readies both players, runs a full ban/pick draft, checks
turn enforcement and rematch, and renders both pages.

## Known limits

- A player's seat is tied to the token in `localStorage`. Clearing site data
  loses host controls (the room keeps running).
- With the file store, rooms exist only on that machine and only in one process.
- No moderation/accounts: anyone with the invite link can join the open seat.
