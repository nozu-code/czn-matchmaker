import raw from "@/data/units.json";
import type { DraftSettings, Unit } from "./types";

export const UNITS: Unit[] = (raw as unknown as Unit[]).map((unit) => ({
  ...unit,
  class: unit.class?.trim() || "Unclassified",
  attribute: unit.attribute?.trim() || "Unclassified",
}));

export const UNIT_BY_ID = new Map<string, Unit>(UNITS.map((u) => [u.id, u]));

export function unit(id: string): Unit | undefined {
  return UNIT_BY_ID.get(id);
}

export function unitName(id: string): string {
  return UNIT_BY_ID.get(id)?.name ?? id;
}

export const CLASSES: string[] = Array.from(
  new Set(UNITS.map((u) => u.class)),
).sort();

export const ATTRIBUTES: string[] = Array.from(
  new Set(UNITS.map((u) => u.attribute)),
).sort();

export const RARITIES: number[] = Array.from(
  new Set(UNITS.map((u) => u.rarity)),
).sort((a, b) => b - a);

/** Point-buy costs: top-rarity units cost more. */
export const FIVE_STAR_COST = 2;
export const FOUR_STAR_COST = 1;

export function unitCost(unitOrId: Unit | string): number {
  const unit =
    typeof unitOrId === "string" ? UNIT_BY_ID.get(unitOrId) : unitOrId;
  if (!unit) return 0;
  return unit.rarity >= 5 ? FIVE_STAR_COST : FOUR_STAR_COST;
}

/** Units that survive the settings' class / attribute filters. */
export function eligibleUnits(settings: DraftSettings): Unit[] {
  return UNITS.filter(
    (u) =>
      (settings.classes.length === 0 || settings.classes.includes(u.class)) &&
      (settings.attributes.length === 0 ||
        settings.attributes.includes(u.attribute)),
  );
}
