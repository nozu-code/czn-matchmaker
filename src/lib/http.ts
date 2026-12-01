import { NextResponse } from "next/server";
import { RuleError } from "./draft";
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
  return NextResponse.json({ error: message }, { status: 500 });
}

export function bearer(request: Request): string | null {
  const header = request.headers.get("x-player-token");
  return header && header.trim() ? header.trim() : null;
}
