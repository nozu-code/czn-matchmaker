import type { LogEntry, RoomState } from "@/lib/types";
import { cx } from "./ui";

const TONE: Record<LogEntry["kind"], string> = {
  system: "bg-fog/50",
  join: "bg-mint",
  ready: "bg-mint/70",
  start: "bg-p1",
  ban: "bg-ban",
  pick: "bg-p2",
  roll: "bg-p2/70",
  timeout: "bg-ban/70",
  blind: "bg-mint/60",
  reset: "bg-fog/50",
};

export function LogFeed({ state }: { state: RoomState }) {
  const entries = [...state.log].reverse().slice(0, 40);

  return (
    <div className="panel flex flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <span className="display text-sm font-semibold uppercase tracking-[0.14em]">
          Feed
        </span>
        <span className="font-mono text-[10px] text-fog">
          seed {state.seed}
        </span>
      </div>
      <ol className="max-h-[300px] space-y-2 overflow-y-auto px-4 py-3 text-[11.5px] leading-snug">
        {entries.map((entry) => (
          <li key={entry.id} className="flex gap-2">
            <span
              className={cx(
                "mt-1.5 size-1.5 shrink-0 rounded-full",
                entry.slot === "p1" && entry.kind !== "ban"
                  ? "bg-p1"
                  : entry.slot === "p2" && entry.kind !== "ban"
                    ? "bg-p2"
                    : TONE[entry.kind],
              )}
            />
            <span className="min-w-0 text-fog">
              <span className="mr-1.5 font-mono text-[10px] text-fog/50" suppressHydrationWarning>
                {new Date(entry.at).toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </span>
              <span className={entry.kind === "ban" ? "text-ban/90" : "text-chalk/90"}>
                {entry.text}
              </span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}
