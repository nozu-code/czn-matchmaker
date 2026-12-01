import { NextResponse } from "next/server";
import { joinRoom, publicRoom } from "@/lib/rooms";
import { jsonError } from "@/lib/http";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ code: string }> },
) {
  try {
    const { code } = await params;
    const body = (await request.json().catch(() => ({}))) as { name?: string };
    const { record, token, slot } = await joinRoom(code, body.name ?? "");
    return NextResponse.json({ ...publicRoom(record), token, slot });
  } catch (error) {
    return jsonError(error);
  }
}
