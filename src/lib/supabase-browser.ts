"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let cached: { url: string; key: string; client: SupabaseClient } | null = null;

/**
 * The room page passes the public URL/key down from the server, so this works
 * with SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY without requiring NEXT_PUBLIC_*
 * variables. Falls back to the legacy public names for local dev.
 */
export function getBrowserSupabase(
  url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
): SupabaseClient | null {
  if (!url || !key) return null;
  if (cached?.url === url && cached.key === key) return cached.client;

  const client = createClient(url, key, {
    auth: { persistSession: false },
  });
  cached = { url, key, client };
  return client;
}
