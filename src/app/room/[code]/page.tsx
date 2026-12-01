import { notFound } from "next/navigation";
import { fetchRoom } from "@/lib/rooms";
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

  return (
    <RoomClient
      initial={{ state: record.state, version: record.version }}
      realtime={Boolean(
        process.env.NEXT_PUBLIC_SUPABASE_URL &&
          process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY &&
          process.env.SUPABASE_SERVICE_ROLE_KEY,
      )}
    />
  );
}
