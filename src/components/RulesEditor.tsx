"use client";

import { useEffect, useRef, useState } from "react";
import { Lock, Sparkles } from "lucide-react";
import {
  ATTRIBUTES,
  CLASSES,
  FOUR_STAR_COST,
  FIVE_STAR_COST,
  eligibleUnits,
} from "@/lib/units";
import {
  describeRules,
  draftPickCount,
  requiredPoolSize,
  sequenceFor,
} from "@/lib/draft";
import type { DraftSettings } from "@/lib/types";
import { Badge, Chip, Segmented, Stepper, Switch, cx } from "./ui";

const TIMERS = [0, 20, 30, 45, 60, 90];
const RESERVES = [0, 15, 30, 45, 60];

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

  const firstSlot = draft.firstPick === "guest" ? "p2" : "p1";
  const fullSequence = sequenceFor(draft, firstSlot, draft.wildcard);
  const sequence = fullSequence.slice(0, 14);
  const pool = eligibleUnits(draft);
  const needed = requiredPoolSize(draft);
  const tooTight = pool.length < needed;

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
            label="Units per player"
            hint="Snake order; a forced wildcard fills one slot"
            value={draft.rounds}
            max={8}
            onChange={(value) => update({ rounds: value })}
            disabled={!editable}
          />
          <Stepper
            label="Opening bans"
            hint="Interactive, before the picks"
            value={draft.bansPerPlayer}
            max={6}
            onChange={(value) => update({ bansPerPlayer: value })}
            disabled={!editable}
          />
          <Stepper
            label="Mid-draft bans"
            hint={
              draftPickCount(draft) > 2
                ? "Second ban round after the first 2 picks each"
                : "Needs 3+ draft picks to have a slot after it"
            }
            value={draft.midBansPerPlayer}
            max={4}
            onChange={(value) => update({ midBansPerPlayer: value })}
            disabled={!editable}
          />

          <div className="flex items-center justify-between gap-3 pt-2">
            <div>
              <div className="text-[13px] font-medium">First ban / pick</div>
              <div className="mt-0.5 text-[11px] text-fog">
                Coin flip resolves from the match seed at start.
              </div>
            </div>
            <div className="w-[210px]">
              <Segmented
                value={draft.firstPick}
                onChange={(value) => update({ firstPick: value })}
                options={[
                  { value: "host", label: "Host" },
                  { value: "guest", label: "Guest" },
                  { value: "random", label: "Coin flip" },
                ]}
                disabled={!editable}
              />
            </div>
          </div>

          <SwitchRow
            label="Mirror picks"
            hint="A unit drafted by one player stays available to the other."
            checked={draft.mirrorPicks}
            onChange={(value) => update({ mirrorPicks: value })}
            disabled={!editable}
          />
          <SwitchRow
            label="Blind bans"
            hint="Both players lock bans at once; duplicates collapse into one."
            checked={draft.blindBans}
            onChange={(value) => update({ blindBans: value })}
            disabled={!editable}
          />

          <div className="flex items-center justify-between gap-3 pt-2">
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
                Off the clock → time bank, then random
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

          <div className="flex items-center justify-between gap-3 pt-2">
            <div>
              <div className="text-[13px] font-medium">Time bank</div>
              <div className="mt-0.5 text-[11px] text-fog">
                Spent automatically when a turn timer hits zero.
              </div>
            </div>
            <div className="flex flex-wrap justify-end gap-1">
              {RESERVES.map((seconds) => (
                <button
                  key={seconds}
                  type="button"
                  disabled={!editable || draft.turnSeconds === 0}
                  onClick={() => update({ reserveSeconds: seconds })}
                  className={cx(
                    "min-w-[38px] rounded-md border px-2 py-1 font-mono text-[11px] transition disabled:opacity-30",
                    draft.reserveSeconds === seconds && draft.turnSeconds > 0
                      ? "border-mint/50 bg-mint/10 text-mint"
                      : "border-line text-fog hover:text-chalk",
                  )}
                >
                  {seconds === 0 ? "off" : `+${seconds}s`}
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

        <section className="space-y-1 px-4 py-3">
          <div className="label pb-1">Composition limits</div>
          <Stepper
            label="Max per class"
            hint="0 = no cap. Applies to drafted units."
            value={draft.maxPerClass}
            max={8}
            onChange={(value) => update({ maxPerClass: value })}
            disabled={!editable}
          />
          <Stepper
            label="Max per attribute"
            hint="0 = no cap. Applies to drafted units."
            value={draft.maxPerAttribute}
            max={8}
            onChange={(value) => update({ maxPerAttribute: value })}
            disabled={!editable}
          />
          <Stepper
            label="Distinct attributes"
            hint="0 = off. Minimum across the final team."
            value={draft.minAttributes}
            max={Math.min(5, draft.rounds)}
            onChange={(value) => update({ minAttributes: value })}
            disabled={!editable}
          />
          <Stepper
            label="Point budget"
            hint={`0 = off · 5★ ${FIVE_STAR_COST} pts · 4★ ${FOUR_STAR_COST} pt`}
            value={draft.pointBudget}
            max={30}
            onChange={(value) => update({ pointBudget: value })}
            disabled={!editable}
          />
          <SwitchRow
            label="Forced wildcard"
            hint="Roll one unit at start; both teams get it for free."
            checked={draft.wildcard}
            onChange={(value) => update({ wildcard: value })}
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
              That leaves too few units for {needed} draft slots, bans and
              rolls. Loosen the filter or lower the counts.
            </p>
          ) : null}
        </section>

        <section className="px-4 py-3">
          <div className="label pb-2">Rule preview</div>
          <p className="text-[12px] leading-relaxed text-fog">
            {describeRules(draft).join(" · ") || "Nothing selected yet."}
          </p>
          {draft.firstPick === "random" ? (
            <p className="mt-1.5 text-[11px] text-fog/80">
              Coin flip is resolved at match start; the preview shows host
              first.
            </p>
          ) : null}
          {sequence.length ? (
            <div className="mt-2 flex flex-wrap gap-1">
              {sequence.map((turn, index) => (
                <span
                  key={index}
                  className={cx(
                    "rounded border px-1.5 py-0.5 font-mono text-[10px]",
                    turn.simultaneous
                      ? "border-mint/40 bg-mint/5 text-mint"
                      : turn.slot === "p1"
                        ? "border-p1/30 bg-p1/5 text-p1"
                        : "border-p2/30 bg-p2/5 text-p2",
                  )}
                >
                  {turn.simultaneous
                    ? `Both blind ban${turn.required ? ` ×${turn.required}` : ""}${
                        turn.stage === "mid" ? " (mid)" : ""
                      }`
                    : `${turn.slot === "p1" ? "P1" : "P2"} ${
                        turn.kind === "ban" ? "ban" : "pick"
                      }`}
                </span>
              ))}
              {fullSequence.length > 14 ? (
                <span className="px-1 text-[10px] text-fog">
                  +{fullSequence.length - 14} more
                </span>
              ) : null}
            </div>
          ) : null}
        </section>
      </div>
    </div>
  );
}

function SwitchRow({
  label,
  hint,
  checked,
  onChange,
  disabled,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3 pt-2">
      <div className="min-w-0">
        <div className="text-[13px] font-medium">{label}</div>
        <div className="mt-0.5 text-[11px] leading-tight text-fog">{hint}</div>
      </div>
      <Switch
        checked={checked}
        onChange={onChange}
        disabled={disabled}
        label={label}
      />
    </div>
  );
}
