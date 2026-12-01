import { NextResponse } from "next/server";
import { getSupabaseConfig } from "@/lib/env";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Safe deployment check — no keys or secrets are returned.
 *
 * If `writesUse` is "publishable", Vercel does not see SUPABASE_SECRET_KEY
 * (usually because the variable was added after the running deployment was
 * built). If `store` is "file", no Supabase config is visible at all.
 */
export async function GET() {
  const config = getSupabaseConfig();
  const store = getStore();

  return NextResponse.json({
    store: store.kind,
    supabase: {
      url: Boolean(config.url),
      publishableKey: Boolean(config.publicKey),
      secretKey: Boolean(config.secretKey),
      writesUse: config.secretKey
        ? "secret"
        : config.publicKey
          ? "publishable"
          : "none",
    },
  });
}
