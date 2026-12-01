"use client";

import { useState } from "react";
import { Check, Copy, RotateCcw, Sparkles, Swords } from "lucide-react";
import { teamPoints } from "@/lib/draft";
import { unit, unitName } from "@/lib/units";
import type { RoomState, Slot } from "@/lib/types";
import { UnitCard } from "./UnitCard";
import { Button, cx } from "./ui";

export function TeamResult({
  state,
  isHost,
  busy,
  onRematch,
}: {
  state: RoomState;
  isHost: boolean;
  busy: boolean;
  onRematch: () => void;
}) {
  const [copied, setCopied] = useState(false);

  async function copyResult() {
    const lines: string[] = [
      `CZN Rules Matchmaker — room ${state.code}`,
      `Seed: ${state.seed}`,
      "",
    ];
    (["p1", "p2"] as Slot[]).forEach((slot) => {
      const player = state.players.find((p) => p.slot === slot);
      const points =
        state.settings.pointBudget > 0
          ? ` — ${teamPoints(state, slot)}/${state.settings.pointBudget} pts`
          : "";
      lines.push(
        `${slot === "p1" ? "P1" : "P2"} ${player ? `(${player.name})` : ""}${points}: ${
          state.picks[slot].map(unitName).join(", ") || "—"
        }`,
      );
    });
    if (state.wildcard) {
      lines.push(`Wildcard (both teams): ${unitName(state.wildcard)}`);
    }
    if (state.bans.units.length) {
      lines.push(`Banned units: ${state.bans.units.map(unitName).join(", ")}`);
    }
    if (state.bans.classes.length) {
      lines.push(`Banned classes: ${state.bans.classes.join(", ")}`);
    }
    if (state.bans.attributes.length) {
      lines.push(`Banned attributes: ${state.bans.attributes.join(", ")}`);
    }
    await navigator.clipboard.writeText(lines.join("\n"));
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  }

  return (
    <div className="panel overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <Swords className="size-4 text-mint" />
          <span className="display text-sm font-semibold uppercase tracking-[0.14em]">
            Final teams
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Button size="sm" variant="ghost" onClick={copyResult}>
            {copied ? (
              <Check className="size-3.5 text-mint" />
            ) : (
              <Copy className="size-3.5" />
            )}
            {copied ? "Copied" : "Copy result"}
          </Button>
          {isHost ? (
            <Button
              size="sm"
              variant="primary"
              onClick={onRematch}
              loading={busy}
            >
              <RotateCcw className="size-3.5" /> Rematch
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid gap-4 p-4 md:grid-cols-2">
        <TeamColumn state={state} slot="p1" />
        <TeamColumn state={state} slot="p2" />
      </div>
    </div>
  );
}

function TeamColumn({ state, slot }: { state: RoomState; slot: Slot }) {
  const player = state.players.find((p) => p.slot === slot);
  const picks = state.picks[slot];
  const tone = slot === "p1" ? "p1" : "p2";
  const points = teamPoints(state, slot);
  const attributes = new Set(
    picks.map((id) => unit(id)?.attribute).filter(Boolean),
  );

  return (
    <div
      className={cx(
        "rounded-xl border p-3",
        slot === "p1"
          ? "border-p1/25 bg-p1/[0.04]"
          : "border-p2/25 bg-p2/[0.04]",
      )}
    >
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <span
            className={cx(
              "grid size-7 place-items-center rounded-md border font-mono text-[11px] font-bold",
              slot === "p1"
                ? "border-p1/40 text-p1"
                : "border-p2/40 text-p2",
            )}
          >
            {slot === "p1" ? "P1" : "P2"}
          </span>
          <span className="truncate text-sm font-semibold">
            {player?.name ?? (slot === "p1" ? "Player 1" : "Player 2")}
          </span>
        </div>
        <div className="flex flex-col items-end gap-0.5 font-mono text-[11px] text-fog">
          <span>
            {picks.length} unit{picks.length === 1 ? "" : "s"}
          </span>
          <span>
            {attributes.size} attr
            {state.settings.pointBudget > 0 ? (
              <span
                className={
                  points > state.settings.pointBudget ? "text-ban" : "text-mint"
                }
              >
                {" "}
                · {points}/{state.settings.pointBudget} pts
              </span>
            ) : null}
          </span>
        </div>
      </div>

      {picks.length === 0 ? (
        <div className="grid h-32 place-items-center rounded-lg border border-dashed border-line text-[12px] text-fog">
          No units assigned.
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {picks.map((id) => {
            const item = unit(id);
            if (!item) return null;
            return (
              <div key={id} className="anim-pop relative">
                <UnitCard unit={item} compact />
                {id === state.wildcard ? (
                  <span className="absolute left-1 top-1 inline-flex items-center gap-1 rounded border border-mint/50 bg-black/70 px-1.5 py-0.5 text-[8px] font-bold uppercase tracking-[0.12em] text-mint backdrop-blur-sm">
                    <Sparkles className="size-2.5" /> wildcard
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      <div
        className={cx(
          "mt-3 h-0.5 w-full rounded-full",
          tone === "p1" ? "bg-p1/50" : "bg-p2/50",
        )}
      />
    </div>
  );
}
