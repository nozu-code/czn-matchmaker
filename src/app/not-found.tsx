import Link from "next/link";

export default function NotFound() {
  return (
    <div className="grid min-h-dvh place-items-center px-5">
      <div className="panel max-w-sm p-6 text-center">
        <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-p1">
          404
        </div>
        <h1 className="display mt-2 text-2xl font-bold">Room not found</h1>
        <p className="mt-2 text-[13px] leading-relaxed text-fog">
          The code is wrong, the room expired, or it was created on a different
          deployment.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex h-10 items-center justify-center rounded-xl bg-mint px-4 text-sm font-medium text-[#04140e] transition hover:brightness-110"
        >
          Back to the lobby
        </Link>
      </div>
    </div>
  );
}
