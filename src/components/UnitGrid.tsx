"use client";

import { useMemo, useState } from "react";
import { Search, SlidersHorizontal, X } from "lucide-react";
import { ATTRIBUTES, CLASSES, UNITS } from "@/lib/units";
import type { RoomState, Slot } from "@/lib/types";
import { UnitCard } from "./UnitCard";
import { Chip, TextInput, cx } from "./ui";

export function UnitGrid({
  state,
  canAct,
  actionKind,
  onSelect,
  poolIds,
}: {
  state: RoomState;
  canAct: boolean;
  actionKind: "ban" | "pick" | null;
  onSelect: (unitId: string) => void;
  poolIds: Set<string>;
}) {
  const [query, setQuery] = useState("");
  const [classFilter, setClassFilter] = useState<string | null>(null);
  const [attrFilter, setAttrFilter] = useState<string | null>(null);
  const [hideTaken, setHideTaken] = useState(false);

  const pickMap = useMemo(() => {
    const map = new Map<string, { slot: Slot; order: number }>();
    (["p1", "p2"] as Slot[]).forEach((slot) => {
      state.picks[slot].forEach((id, index) => {
        map.set(id, { slot, order: index + 1 });
      });
    });
    return map;
  }, [state.picks]);

  const banned = useMemo(() => new Set(state.bans.units), [state.bans.units]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return UNITS.filter((unit) => {
      if (classFilter && unit.class !== classFilter) return false;
      if (attrFilter && unit.attribute !== attrFilter) return false;
      if (
        q &&
        !`${unit.name} ${unit.class} ${unit.attribute} ${unit.faction}`
          .toLowerCase()
          .includes(q)
      )
        return false;
      if (hideTaken && (pickMap.has(unit.id) || banned.has(unit.id))) return false;
      return true;
    });
  }, [query, classFilter, attrFilter, hideTaken, pickMap, banned]);

  const takenCount = state.bans.units.length + state.picks.p1.length + state.picks.p2.length;
  const hasFilters = Boolean(query || classFilter || attrFilter || hideTaken);

  return (
    <div className="flex flex-col gap-3">
      <div className="panel flex flex-col gap-3 p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[160px] flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-fog" />
            <TextInput
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search units…"
              className="h-9 pl-8 text-[12px]"
            />
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-fog">
            <SlidersHorizontal className="size-3.5" />
            <span className="font-mono tabular-nums">
              {visible.length}/{UNITS.length}
            </span>
            {takenCount > 0 ? (
              <span className="text-fog/60">· {takenCount} taken</span>
            ) : null}
          </div>
          <button
            type="button"
            onClick={() => setHideTaken((value) => !value)}
            className={cx(
              "rounded-lg border px-2.5 py-1.5 text-[11px] font-medium transition",
              hideTaken
                ? "border-mint/50 bg-mint/10 text-mint"
                : "border-line text-fog hover:text-chalk",
            )}
          >
            Available only
          </button>
          {hasFilters ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setClassFilter(null);
                setAttrFilter(null);
                setHideTaken(false);
              }}
              className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-[11px] text-fog transition hover:text-chalk"
            >
              <X className="size-3" /> Clear
            </button>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="label mr-1">Class</span>
          {CLASSES.map((item) => (
            <Chip
              key={item}
              active={classFilter === item}
              onClick={() =>
                setClassFilter((current) => (current === item ? null : item))
              }
            >
              {item}
            </Chip>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="label mr-1">Attr</span>
          {ATTRIBUTES.map((item) => (
            <Chip
              key={item}
              active={attrFilter === item}
              onClick={() =>
                setAttrFilter((current) => (current === item ? null : item))
              }
            >
              {item}
            </Chip>
          ))}
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="panel grid place-items-center p-10 text-sm text-fog">
          No units match that filter.
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 md:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7">
          {visible.map((unit) => {
            const isBanned = banned.has(unit.id);
            const pick = pickMap.get(unit.id) ?? null;
            const out = !poolIds.has(unit.id);
            const clickable = canAct && !isBanned && !pick && !out;
            return (
              <UnitCard
                key={unit.id}
                unit={unit}
                pick={pick}
                banned={isBanned}
                out={out}
                disabled={!clickable}
                onClick={clickable ? () => onSelect(unit.id) : undefined}
              />
            );
          })}
        </div>
      )}

      {canAct ? (
        <div className="text-center text-[11px] text-fog">
          Click a unit to {actionKind === "ban" ? "ban" : "pick"} it. Hover to
          check class and attribute.
        </div>
      ) : null}
    </div>
  );
}
