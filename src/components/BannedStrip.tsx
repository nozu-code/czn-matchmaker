import { Ban, Lock } from "lucide-react";
import { unit } from "@/lib/units";
import type { RoomState } from "@/lib/types";

export function BannedStrip({ state }: { state: RoomState }) {
  const hasAnything =
    state.bans.units.length > 0 ||
    state.bans.classes.length > 0 ||
    state.bans.attributes.length > 0 ||
    Boolean(state.blind);

  if (!hasAnything) return null;

  return (
    <div className="panel px-3 py-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-ban">
          <Ban className="size-3" /> Banned
        </span>

        {state.blind ? (
          <span className="inline-flex items-center gap-1 rounded-md border border-mint/30 bg-mint/5 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-mint">
            <Lock className="size-2.5" />
            {state.blind.stage === "mid" ? "mid " : ""}blind · P1{" "}
            {state.blind.locked.p1 ? "locked" : "choosing"} · P2{" "}
            {state.blind.locked.p2 ? "locked" : "choosing"}
          </span>
        ) : null}

        {state.bans.classes.map((item) => (
          <span
            key={`class-${item}`}
            className="rounded-md border border-ban/30 bg-ban/10 px-2 py-0.5 text-[11px] font-medium text-ban"
          >
            {item} <span className="text-ban/50">class</span>
          </span>
        ))}
        {state.bans.attributes.map((item) => (
          <span
            key={`attr-${item}`}
            className="rounded-md border border-ban/30 bg-ban/10 px-2 py-0.5 text-[11px] font-medium text-ban"
          >
            {item} <span className="text-ban/50">attr</span>
          </span>
        ))}

        {state.bans.units.length ? (
          <span className="mx-1 h-4 w-px bg-line" />
        ) : null}

        <div className="flex flex-wrap items-center gap-1.5">
          {state.bans.units.map((id) => {
            const item = unit(id);
            if (!item) return null;
            return (
              <span
                key={id}
                title={`Banned: ${item.name}`}
                className="group relative h-11 w-8 overflow-hidden rounded border border-ban/40"
              >
                <img
                  src={item.image}
                  alt={item.name}
                  className="absolute inset-0 size-full object-cover object-[50%_25%] origin-top scale-[1.3] opacity-70"
                />
                <span className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                <span className="absolute inset-x-0 bottom-0 truncate px-0.5 text-center text-[8px] font-medium text-chalk/80">
                  {item.name}
                </span>
                <Ban className="absolute right-0.5 top-0.5 size-2.5 text-ban drop-shadow" />
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
