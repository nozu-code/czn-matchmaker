"use client";

import { useEffect, useRef, useState } from "react";
import { Lock, Sparkles } from "lucide-react";
import { ATTRIBUTES, CLASSES, eligibleUnits } from "@/lib/units";
import { describeRules, sequenceFor } from "@/lib/draft";
import type { DraftSettings } from "@/lib/types";
import { Badge, Chip, Segmented, Stepper, cx } from "./ui";

const TIMERS = [0, 20, 30, 45, 60, 90];

export function RulesEditor({
  settings,
  onChange,
  onDraft,
  editable,
}: {
  settings: DraftSettings;
  onChange: (next: DraftSettings) => void;
  onDraft?: (next: DraftSettings) => void;
  editable: boolean;
}) {
  const [draft, setDraft] = useState(settings);
  const dirty = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (!dirty.current) setDraft(settings);
  }, [settings]);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  function update(patch: Partial<DraftSettings>) {
    if (!editable) return;
    const next = { ...draft, ...patch };
    setDraft(next);
    onDraft?.(next);
    dirty.current = true;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      dirty.current = false;
      onChange(next);
    }, 350);
  }

  const pool = eligibleUnits(draft);
  const needed = draft.rounds * 2 + draft.bansPerPlayer * 2 + draft.randomUnitBans;
  const tooTight = pool.length < needed + 1;
  const sequence = sequenceFor(draft).slice(0, 14);

  return (
    <div className="panel overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <Sparkles className="size-4 text-p1" />
          <span className="display text-sm font-semibold uppercase tracking-[0.14em]">
            Match rules
          </span>
        </div>
        {editable ? (
          <Badge tone="mint">host editing</Badge>
        ) : (
          <Badge>
            <Lock className="size-2.5" /> locked
          </Badge>
        )}
      </div>

      <div className="divide-y divide-line/70">
        <section className="space-y-1 px-4 py-3">
          <div className="label pb-1">Draft</div>
          <Stepper
            label="Picks per player"
            hint="Snake order: 1-2-2-1-1-2"
            value={draft.rounds}
            max={8}
            onChange={(value) => update({ rounds: value })}
            disabled={!editable}
          />
          <Stepper
            label="Bans per player"
            hint="Interactive, before the picks"
            value={draft.bansPerPlayer}
            max={6}
            onChange={(value) => update({ bansPerPlayer: value })}
            disabled={!editable}
          />
          <div className="flex items-center justify-between gap-3 pt-1.5">
            <div>
              <div className="text-[13px] font-medium">Control</div>
              <div className="mt-0.5 text-[11px] text-fog">
                Do players pick, or does the room roll?
              </div>
            </div>
            <div className="w-[168px]">
              <Segmented
                value={draft.pickMode}
                onChange={(value) => update({ pickMode: value })}
                options={[
                  { value: "choose", label: "Players pick" },
                  { value: "random", label: "Auto roll" },
                ]}
                disabled={!editable}
              />
            </div>
          </div>
          <div className="flex items-center justify-between gap-3 pt-2">
            <div>
              <div className="text-[13px] font-medium">Turn timer</div>
              <div className="mt-0.5 text-[11px] text-fog">
                Off the clock → random pick
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-1">
              {TIMERS.map((seconds) => (
                <button
                  key={seconds}
                  type="button"
                  disabled={!editable}
                  onClick={() => update({ turnSeconds: seconds })}
                  className={cx(
                    "min-w-[38px] rounded-md border px-2 py-1 font-mono text-[11px] transition",
                    draft.turnSeconds === seconds
                      ? "border-mint/50 bg-mint/10 text-mint"
                      : "border-line text-fog hover:text-chalk",
                  )}
                >
                  {seconds === 0 ? "off" : `${seconds}s`}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="space-y-1 px-4 py-3">
          <div className="label pb-1">Random bans</div>
          <Stepper
            label="Unit bans"
            hint="Rolled from the pool at match start"
            value={draft.randomUnitBans}
            max={20}
            onChange={(value) => update({ randomUnitBans: value })}
            disabled={!editable}
          />
          <Stepper
            label="Class bans"
            hint="Whole class leaves the pool"
            value={draft.randomClassBans}
            max={Math.max(0, CLASSES.length - 1)}
            onChange={(value) => update({ randomClassBans: value })}
            disabled={!editable}
          />
          <Stepper
            label="Attribute bans"
            hint="Whole attribute leaves the pool"
            value={draft.randomAttributeBans}
            max={Math.max(0, ATTRIBUTES.length - 1)}
            onChange={(value) => update({ randomAttributeBans: value })}
            disabled={!editable}
          />
        </section>

        <section className="px-4 py-3">
          <div className="label pb-2">Unit pool</div>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {CLASSES.map((item) => {
              const active = draft.classes.includes(item);
              return (
                <Chip
                  key={item}
                  active={active}
                  disabled={!editable}
                  onClick={() =>
                    update({
                      classes: active
                        ? draft.classes.filter((c) => c !== item)
                        : [...draft.classes, item],
                    })
                  }
                >
                  {item}
                </Chip>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ATTRIBUTES.map((item) => {
              const active = draft.attributes.includes(item);
              return (
                <Chip
                  key={item}
                  active={active}
                  tone="p2"
                  disabled={!editable}
                  onClick={() =>
                    update({
                      attributes: active
                        ? draft.attributes.filter((a) => a !== item)
                        : [...draft.attributes, item],
                    })
                  }
                >
                  {item}
                </Chip>
              );
            })}
          </div>
          <div className="mt-2 flex items-center justify-between text-[11px]">
            <span className="text-fog">
              {draft.classes.length || draft.attributes.length
                ? "Filtered pool"
                : "All classes and attributes"}
            </span>
            <span
              className={cx(
                "font-mono",
                tooTight ? "text-ban" : "text-mint",
              )}
            >
              {pool.length} units
            </span>
          </div>
          {tooTight ? (
            <p className="mt-2 rounded-lg border border-ban/30 bg-ban/10 px-2.5 py-2 text-[11px] leading-snug text-ban">
              That leaves too few units for {needed} picks and bans. Loosen the
              filter or lower the counts.
            </p>
          ) : null}
        </section>

        <section className="px-4 py-3">
          <div className="label pb-2">Rule preview</div>
          <p className="text-[12px] leading-relaxed text-fog">
            {describeRules(draft).join(" · ") || "Nothing selected yet."}
          </p>
          {sequence.length ? (
            <div className="mt-2 flex flex-wrap gap-1">
              {sequence.map((turn, index) => (
                <span
                  key={index}
                  className={cx(
                    "rounded border px-1.5 py-0.5 font-mono text-[10px]",
                    turn.slot === "p1"
                      ? "border-p1/30 bg-p1/5 text-p1"
                      : "border-p2/30 bg-p2/5 text-p2",
                  )}
                >
                  {turn.slot === "p1" ? "P1" : "P2"} {turn.kind === "ban" ? "ban" : "pick"}
                </span>
              ))}
              {sequenceFor(draft).length > 14 ? (
                <span className="px-1 text-[10px] text-fog">
                  +{sequenceFor(draft).length - 14} more
                </span>
              ) : null}
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}
