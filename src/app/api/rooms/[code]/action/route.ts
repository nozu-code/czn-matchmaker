import { NextResponse } from "next/server";
import { performAction, publicRoom } from "@/lib/rooms";
import { bearer, jsonError } from "@/lib/http";
import type { Action } from "@/lib/types";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await params;
    const body = (await request.json().catch(() => ({}))) as Action;
    const { record, slot } = await performAction(code, bearer(request), body);
    return NextResponse.json({ ...publicRoom(record), slot });
  } catch (error) {
    return jsonError(error);
  }
}
