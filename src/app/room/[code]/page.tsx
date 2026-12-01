import { notFound } from "next/navigation";
import { fetchRoom } from "@/lib/rooms";
import { getSupabaseConfig } from "@/lib/env";
import { RoomClient } from "@/components/RoomClient";

export const dynamic = "force-dynamic";

export default async function RoomPage({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  const { code } = await params;
  const record = await fetchRoom(code);
  if (!record) notFound();

  const supabase = getSupabaseConfig();

  return (
    <RoomClient
      initial={{ state: record.state, version: record.version }}
      realtime={Boolean(supabase.url && supabase.publicKey)}
      supabaseUrl={supabase.url ?? undefined}
      supabaseKey={supabase.publicKey ?? undefined}
    />
  );
}
