import { Ban } from "lucide-react";
import type { Slot, Unit } from "@/lib/types";
import { cx } from "./ui";

const CLASS_ICON_URL: Record<string, string> = {
  Vanguard: "https://cdn.prydwen.gg/images/chaos/icons/class_vanguard.webp",
  Striker: "https://cdn.prydwen.gg/images/chaos/icons/class_striker.webp",
  Ranger: "https://cdn.prydwen.gg/images/chaos/icons/class_ranger.webp",
  Controller: "https://cdn.prydwen.gg/images/chaos/icons/class_controller.webp",
  Hunter: "https://cdn.prydwen.gg/images/chaos/icons/class_hunter.webp",
  Psionic: "https://cdn.prydwen.gg/images/chaos/icons/class_psionic.webp",
};

const ATTRIBUTE_STYLE: Record<
  string,
  { url: string; bg: string; tintColor: string }
> = {
  Order: {
    url: "https://cdn.prydwen.gg/images/chaos/icons/element_order.webp",
    bg: "bg-[#4f9e63]",
    tintColor: "#4f9e63",
  },
  Instinct: {
    url: "https://cdn.prydwen.gg/images/chaos/icons/element_instinct.webp",
    bg: "bg-[#d98a3c]",
    tintColor: "#d98a3c",
  },
  Justice: {
    url: "https://cdn.prydwen.gg/images/chaos/icons/element_justice.webp",
    bg: "bg-[#3f7fd0]",
    tintColor: "#3f7fd0",
  },
  Passion: {
    url: "https://cdn.prydwen.gg/images/chaos/icons/element_passion.webp",
    bg: "bg-[#cf4358]",
    tintColor: "#cf4358",
  },
  Void: {
    url: "https://cdn.prydwen.gg/images/chaos/icons/element_void.webp",
    bg: "bg-[#8a63d2]",
    tintColor: "#8a63d2",
  },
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
  const classIconUrl = CLASS_ICON_URL[unit.class];
  const attribute = ATTRIBUTE_STYLE[unit.attribute];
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
        "group relative w-full overflow-hidden rounded-lg border-2 bg-transparent text-left transition-all duration-200",
        banned && "border-ban/50",
        pick &&
          (pick.both
            ? "border-mint ring-1 ring-mint/60"
            : pick.slot === "p1"
              ? "border-p1 ring-1 ring-p1/60"
              : "border-p2 ring-1 ring-p2/60"),
        selected && "border-mint ring-2 ring-mint/70",
        !banned &&
          !pick &&
          !selected &&
          (unit.rarity >= 5
            ? "border-[#d4af37]"
            : unit.rarity === 4
              ? "border-[#5b8fd6]"
              : "border-white/[0.08]"),
        clickable &&
          "cursor-pointer hover:-translate-y-0.5 hover:border-white/25 hover:shadow-[0_12px_28px_-14px_rgba(0,0,0,.95)]",
      )}
    >
      <div
        className="relative aspect-square overflow-hidden bg-[#17181c]"
        style={{
          backgroundColor: attribute?.tintColor
            ? `color-mix(in srgb, ${attribute.tintColor} 12%, #17181c)`
            : undefined,
        }}
      >
        <img
          src={unit.image}
          alt={unit.name}
          loading="lazy"
          draggable={false}
          className={cx(
            "absolute inset-0 size-full object-cover object-[50%_25%] origin-top scale-[2] translate-y-[-10%] transition duration-300",
            out && !banned && !pick && "opacity-45 grayscale",
            clickable && "group-hover:scale-[2.1]",
          )}
        />

        {/* blend the art into the footer */}
        <span className="pointer-events-none absolute inset-x-0 bottom-0 h-1/4 bg-gradient-to-t from-[#17181c]/80 via-[#17181c]/40 to-transparent" />

        <span className="pointer-events-none absolute left-1.5 top-1.5 flex flex-col items-start gap-1">
          {classIconUrl ? (
            <img
              src={classIconUrl}
              alt=""
              draggable={false}
              className="size-[28px] object-contain drop-shadow-[0_1px_2px_rgba(0,0,0,.9)]"
            />
          ) : null}
          <span
            className={cx(
              "grid size-[28px] place-items-center rounded-[4px] shadow-[0_1px_4px_rgba(0,0,0,.6)]",
              attribute?.bg ?? "bg-white/20",
            )}
          >
            {attribute?.url ? (
              <img
                src={attribute.url}
                alt=""
                draggable={false}
                className="size-[24px] object-contain"
              />
            ) : null}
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

      <div className="bg-transparent px-2 pb-1 pt-1">
        <div className="truncate text-center text-[16px] font-semibold leading-tight text-[#f4f4f5]">
          {unit.name}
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
