import {
  Ban,
  Crosshair,
  Flame,
  Leaf,
  Moon,
  Orbit,
  Scale,
  Shield,
  SlidersHorizontal,
  Sun,
  Swords,
  Target,
} from "lucide-react";
import type { Slot, Unit } from "@/lib/types";
import { cx } from "./ui";

const CLASS_ICON: Record<
  string,
  React.ComponentType<{ className?: string; strokeWidth?: number }>
> = {
  Vanguard: Shield,
  Striker: Swords,
  Ranger: Crosshair,
  Controller: SlidersHorizontal,
  Hunter: Target,
  Psionic: Orbit,
};

const ATTRIBUTE_STYLE: Record<
  string,
  {
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    bg: string;
  }
> = {
  Order: { icon: Sun, bg: "bg-[#4f9e63]" },
  Instinct: { icon: Leaf, bg: "bg-[#d98a3c]" },
  Justice: { icon: Scale, bg: "bg-[#3f7fd0]" },
  Passion: { icon: Flame, bg: "bg-[#cf4358]" },
  Void: { icon: Moon, bg: "bg-[#8a63d2]" },
};

export const CLASS_COLOR: Record<string, string> = {
  Vanguard: "text-[#ffbf69]",
  Striker: "text-[#ff7a8a]",
  Ranger: "text-[#8be28b]",
  Controller: "text-[#b79bff]",
  Hunter: "text-[#59c8ff]",
  Psionic: "text-[#ff8ad8]",
};

/** Reference-style roster card: square art over a warm backdrop, then a
 *  two-line footer with the name and "Class · Faction". */
export function UnitCard({
  unit,
  pick,
  banned,
  out,
  onClick,
  disabled,
  selected,
}: {
  unit: Unit;
  pick?: { slot: Slot; order: number; both?: boolean } | null;
  banned?: boolean;
  out?: boolean;
  onClick?: () => void;
  compact?: boolean;
  disabled?: boolean;
  selected?: boolean;
}) {
  const ClassIcon = CLASS_ICON[unit.class];
  const attribute = ATTRIBUTE_STYLE[unit.attribute];
  const AttributeIcon = attribute?.icon ?? Sun;
  const clickable = Boolean(onClick) && !disabled;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!clickable}
      title={`${unit.name} · ${unit.class}${
        unit.faction ? ` · ${unit.faction}` : ""
      } · ${unit.attribute}`}
      className={cx(
        "group relative w-full overflow-hidden rounded-lg border text-left transition-all duration-200",
        unit.rarity === 4 ? "bg-[#bcd6f7]" : "bg-[#17181c]",
        banned && "border-ban/50",
        pick &&
          (pick.both
            ? "border-mint ring-1 ring-mint/60"
            : pick.slot === "p1"
              ? "border-p1 ring-1 ring-p1/60"
              : "border-p2 ring-1 ring-p2/60"),
        selected && "border-mint ring-2 ring-mint/70",
        !banned && !pick && !selected && "border-white/[0.08]",
        clickable &&
          "cursor-pointer hover:-translate-y-0.5 hover:border-white/25 hover:shadow-[0_12px_28px_-14px_rgba(0,0,0,.95)]",
      )}
    >
      <div className="relative aspect-square overflow-hidden bg-[radial-gradient(130%_95%_at_50%_18%,#7d6838_0%,#5d4d2c_48%,#2b2821_82%,#191a1d_100%)]">
        <img
          src={unit.image}
          alt={unit.name}
          loading="lazy"
          draggable={false}
          className={cx(
            "absolute left-0 top-0 h-[200%] w-full max-w-none object-cover object-[50%_10%] transition duration-300",
            out && !banned && !pick && "opacity-45 grayscale",
            clickable && "group-hover:scale-[1.05]",
          )}
        />

        {/* blend the art into the footer */}
        <span
          className={cx(
            "pointer-events-none absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t to-transparent",
            unit.rarity === 4
              ? "from-[#bcd6f7] via-[#bcd6f7]/35"
              : "from-[#17181c] via-[#17181c]/35",
          )}
        />

        <span className="pointer-events-none absolute left-1.5 top-1.5 flex flex-col items-start gap-1">
          {ClassIcon ? (
            <ClassIcon
              className="size-[15px] text-white/90 drop-shadow-[0_1px_2px_rgba(0,0,0,.9)]"
              strokeWidth={1.9}
            />
          ) : null}
          <span
            className={cx(
              "grid size-[18px] place-items-center rounded-[4px] shadow-[0_1px_4px_rgba(0,0,0,.6)]",
              attribute?.bg ?? "bg-white/20",
            )}
          >
            <AttributeIcon className="size-3 text-white" strokeWidth={2.2} />
          </span>
        </span>

        {pick ? (
          <span
            className={cx(
              "absolute right-1.5 top-1.5 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-bold backdrop-blur-sm",
              pick.both
                ? "border-mint/50 bg-black/55 text-mint"
                : pick.slot === "p1"
                  ? "border-p1/50 bg-black/55 text-p1"
                  : "border-p2/50 bg-black/55 text-p2",
            )}
          >
            {pick.both
              ? "P1 ⇄ P2"
              : `P${pick.slot === "p1" ? 1 : 2} · ${pick.order}`}
          </span>
        ) : null}

        {selected ? (
          <span className="pointer-events-none absolute inset-0 grid place-items-center bg-mint/15">
            <span className="flex items-center gap-1 rounded-md border border-mint/60 bg-black/70 px-2 py-1 text-mint">
              <Ban className="size-3.5" strokeWidth={2.5} />
              <span className="display text-[10px] font-bold tracking-[0.18em]">
                SELECTED
              </span>
            </span>
          </span>
        ) : null}

        {out && !banned && !pick ? (
          <span className="absolute inset-x-0 top-[62%] text-center">
            <span className="rounded bg-black/65 px-1.5 py-0.5 font-mono text-[8px] uppercase tracking-[0.16em] text-fog">
              out of pool
            </span>
          </span>
        ) : null}
      </div>

      <div className="px-2.5 pb-2 pt-1.5">
        <div
          className={cx(
            "truncate text-[13px] font-semibold leading-tight",
            unit.rarity === 4 ? "text-[#1a2a44]" : "text-[#f4f4f5]",
          )}
        >
          {unit.name}
        </div>
        <div
          className={cx(
            "truncate text-[11px] leading-snug",
            unit.rarity === 4 ? "text-[#3a4a66]" : "text-[#8d8f98]",
          )}
        >
          {unit.class}
          {unit.faction ? ` · ${unit.faction}` : ""}
        </div>
      </div>

      {banned ? (
        <>
          <span className="absolute inset-0 bg-[#14060a]/70" />
          <span className="absolute inset-0 grid place-items-center">
            <span className="flex flex-col items-center gap-1 text-ban">
              <Ban className="size-6" strokeWidth={2.4} />
              <span className="display text-[10px] font-bold tracking-[0.2em]">
                BANNED
              </span>
            </span>
          </span>
        </>
      ) : null}

      {pick ? (
        <span
          className={cx(
            "pointer-events-none absolute inset-0",
            pick.slot === "p1"
              ? "bg-gradient-to-t from-p1/20 via-transparent to-transparent"
              : "bg-gradient-to-t from-p2/20 via-transparent to-transparent",
          )}
        />
      ) : null}

      {pick ? (
        <span
          className={cx(
            "absolute bottom-0 left-0 h-0.5 w-full",
            pick.slot === "p1" ? "bg-p1" : "bg-p2",
          )}
        />
      ) : null}
    </button>
  );
}
