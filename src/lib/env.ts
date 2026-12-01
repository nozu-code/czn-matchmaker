/**
 * Supabase configuration.
 *
 * Supports the current Supabase/Vercel names as well as the legacy
 * NEXT_PUBLIC_* names:
 *
 *   URL        SUPABASE_URL                | NEXT_PUBLIC_SUPABASE_URL
 *   public key SUPABASE_PUBLISHABLE_KEY    | NEXT_PUBLIC_SUPABASE_ANON_KEY
 *                                          | SUPABASE_ANON_KEY
 *   secret key SUPABASE_SECRET_KEY         | SUPABASE_SERVICE_ROLE_KEY
 *
 * The public key is safe to hand to the browser (Realtime needs it). The
 * secret key is server-only and is what lets the API write to `rooms` without
 * loosening RLS.
 */
export type SupabaseConfig = {
  url: string | null;
  publicKey: string | null;
  secretKey: string | null;
};

function value(...candidates: (string | undefined)[]): string | null {
  for (const candidate of candidates) {
    const trimmed = candidate?.trim();
    if (trimmed) return trimmed;
  }
  return null;
}

export function getSupabaseConfig(): SupabaseConfig {
  return {
    url: value(process.env.SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_URL),
    publicKey: value(
      process.env.SUPABASE_PUBLISHABLE_KEY,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      process.env.SUPABASE_ANON_KEY,
    ),
    secretKey: value(
      process.env.SUPABASE_SECRET_KEY,
      process.env.SUPABASE_SERVICE_ROLE_KEY,
    ),
  };
}

/** The key the server uses for reads/writes: secret when available. */
export function getSupabaseServerKey(config = getSupabaseConfig()) {
  return config.secretKey ?? config.publicKey;
}

export function isSupabaseConfigured(config = getSupabaseConfig()) {
  return Boolean(config.url && getSupabaseServerKey(config));
}
