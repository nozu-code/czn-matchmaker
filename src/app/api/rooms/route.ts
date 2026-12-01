import { NextResponse } from "next/server";
import { createRoomRecord, publicRoom } from "@/lib/rooms";
import { jsonError } from "@/lib/http";

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => ({}))) as {
      name?: string;
      settings?: Record<string, unknown>;
    };
    const { record, token } = await createRoomRecord(
      body.name ?? "",
      body.settings as never,
    );
    return NextResponse.json({ ...publicRoom(record), token, slot: "p1" });
  } catch (error) {
    return jsonError(error);
  }
}
