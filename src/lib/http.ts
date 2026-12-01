import { NextResponse } from "next/server";
import { RuleError } from "./draft";
import { getSupabaseConfig } from "./env";
import { ConflictError, NotFoundError } from "./store";

export function jsonError(error: unknown): NextResponse {
  if (error instanceof RuleError) {
    return NextResponse.json({ error: error.message }, { status: 400 });
  }
  if (error instanceof NotFoundError) {
    return NextResponse.json({ error: error.message }, { status: 404 });
  }
  if (error instanceof ConflictError) {
    return NextResponse.json({ error: error.message }, { status: 409 });
  }
  console.error(error);
  const message =
    error instanceof Error ? error.message : "Something went wrong.";

  if (/row-level security|permission denied|not allowed/i.test(message)) {
    const config = getSupabaseConfig();
    const hint = config.secretKey
      ? "SUPABASE_SECRET_KEY is visible to this deployment but Supabase still rejected the write. Verify that the value is a valid secret key (sb_secret_…) for this project."
      : "This deployment is still using the publishable key, so SUPABASE_SECRET_KEY is not visible to it. Vercel only applies env changes to new deployments — add the variable and redeploy (or run supabase/schema-publishable.sql).";
    return NextResponse.json(
      { error: `Supabase blocked the write. ${hint}` },
      { status: 500 },
    );
  }

  return NextResponse.json({ error: message }, { status: 500 });
}

export function bearer(request: Request): string | null {
  const header = request.headers.get("x-player-token");
  return header && header.trim() ? header.trim() : null;
}
