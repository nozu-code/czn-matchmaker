import { Crown, Hourglass, Lock, Swords, Timer } from "lucide-react";
import { sequenceFor } from "@/lib/draft";
import type { RoomState, Slot } from "@/lib/types";
import { Badge, cx } from "./ui";

export function MatchBar({
  state,
  now,
  mySlot,
}: {
  state: RoomState;
  now: number | null;
  mySlot: Slot | null;
}) {
  const p1 = state.players.find((p) => p.slot === "p1");
  const p2 = state.players.find((p) => p.slot === "p2");
  const turn = state.turn;
  const blind = state.blind;
  const activeP1 =
    Boolean(turn) &&
    state.phase !== "done" &&
    (turn?.simultaneous ? !blind?.locked.p1 : turn?.slot === "p1");
  const activeP2 =
    Boolean(turn) &&
    state.phase !== "done" &&
    (turn?.simultaneous ? !blind?.locked.p2 : turn?.slot === "p2");

  return (
    <div className="grid grid-cols-2 items-stretch gap-2 md:grid-cols-[1fr_auto_1fr]">
      <div className="order-1 h-full md:order-none">
        <PlayerCard
          slot="p1"
          name={p1?.name ?? "Player 1"}
          host={Boolean(p1?.host)}
          ready={Boolean(p1?.ready)}
          picks={state.picks.p1.length}
          bank={state.timeBanks.p1}
          active={activeP1}
          isYou={mySlot === "p1"}
          present={Boolean(p1)}
          side="left"
        />
      </div>

      <div className="order-3 col-span-2 md:order-none md:col-span-1">
        <CenterCard state={state} now={now} mySlot={mySlot} />
      </div>

      <div className="order-2 h-full md:order-none">
        <PlayerCard
          slot="p2"
          name={p2?.name ?? "Waiting for player 2"}
          host={false}
          ready={Boolean(p2?.ready)}
          picks={state.picks.p2.length}
          bank={state.timeBanks.p2}
          active={activeP2}
          isYou={mySlot === "p2"}
          present={Boolean(p2)}
          side="right"
        />
      </div>
    </div>
  );
}

function PlayerCard({
  slot,
  name,
  host,
  ready,
  picks,
  bank,
  active,
  isYou,
  present,
  side,
}: {
  slot: Slot;
  name: string;
  host: boolean;
  ready: boolean;
  picks: number;
  bank: number;
  active: boolean;
  isYou: boolean;
  present: boolean;
  side: "left" | "right";
}) {
  const tone = slot === "p1" ? "p1" : "p2";

  return (
    <div
      className={cx(
        "panel relative flex h-full items-center gap-2.5 overflow-hidden p-2.5 transition sm:gap-3 sm:p-3",
        !present && "opacity-60",
        active &&
          (slot === "p1"
            ? "border-p1/50 shadow-[0_0_30px_-14px_rgba(245,166,91,.7)]"
            : "border-p2/50 shadow-[0_0_30px_-14px_rgba(89,200,255,.7)]"),
        side === "right" && "md:flex-row-reverse md:text-right",
      )}
    >
      <div
        className={cx(
          "grid size-10 shrink-0 place-items-center rounded-xl border font-display text-lg font-bold sm:size-11",
          slot === "p1"
            ? "border-p1/30 bg-p1/10 text-p1"
            : "border-p2/30 bg-p2/10 text-p2",
        )}
      >
        {name.trim().charAt(0).toUpperCase() || "?"}
      </div>
      <div className={cx("min-w-0 flex-1", side === "right" && "md:items-end")}>
        <div
          className={cx(
            "flex items-center gap-1.5",
            side === "right" && "md:justify-end",
          )}
        >
          <span className="truncate text-[13px] font-semibold text-chalk sm:text-sm">
            {name}
          </span>
          {host ? (
            <Crown className="hidden size-3.5 shrink-0 text-[#e8c98a] sm:block" />
          ) : null}
          {isYou ? (
            <Badge tone={tone} className="shrink-0">
              you
            </Badge>
          ) : null}
        </div>
        <div
          className={cx(
            "mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-fog",
            side === "right" && "md:justify-end",
          )}
        >
          {stateReadyLabel(ready, present, picks, bank)}
        </div>
      </div>
      {active ? (
        <span
          className={cx(
            "absolute inset-y-0 w-0.5",
            side === "left" ? "left-0" : "right-0",
            slot === "p1" ? "bg-p1" : "bg-p2",
          )}
        />
      ) : null}
    </div>
  );
}

function stateReadyLabel(
  ready: boolean,
  present: boolean,
  picks: number,
  bank: number,
) {
  if (!present) return <span className="text-fog/70">slot open</span>;
  return (
    <>
      <span
        className={cx(
          "size-1.5 rounded-full",
          ready ? "bg-mint" : "bg-fog/40",
        )}
      />
      <span>{ready ? "ready" : "not ready"}</span>
      <span className="text-fog/40">·</span>
      <span className="font-mono tabular-nums">{picks} units</span>
      {bank > 0 ? (
        <>
          <span className="text-fog/40">·</span>
          <span className="font-mono tabular-nums text-mint">+{bank}s</span>
        </>
      ) : null}
    </>
  );
}

function CenterCard({
  state,
  now,
  mySlot,
}: {
  state: RoomState;
  now: number | null;
  mySlot: Slot | null;
}) {
  const turn = state.turn;
  const blind = state.blind;
  const isMine = Boolean(
    turn &&
      (turn.simultaneous
        ? blind && mySlot && !blind.locked[mySlot]
        : turn.slot === mySlot),
  );

  if (state.phase === "lobby") {
    const ready = state.players.filter((p) => p.ready).length;
    return (
      <div className="panel flex min-w-[220px] flex-col items-center justify-center gap-1.5 px-5 py-3">
        <div className="flex items-center gap-1.5 text-fog">
          <Hourglass className="size-3.5" />
          <span className="label">Lobby</span>
        </div>
        <div className="display text-lg font-semibold tracking-wide">
          {ready}/{state.players.length} ready
        </div>
        <div className="text-[11px] text-fog">
          {state.players.length < 2
            ? "Share the code to bring a friend"
            : "Both ready → start"}
        </div>
      </div>
    );
  }

  if (state.phase === "done" || !turn) {
    return (
      <div className="panel flex min-w-[220px] flex-col items-center justify-center gap-1 px-5 py-3">
        <Swords className="size-4 text-mint" />
        <div className="display text-lg font-semibold tracking-wide text-mint">
          Draft complete
        </div>
        <div className="text-[11px] text-fog">Teams are locked in</div>
      </div>
    );
  }

  const secondsLeft =
    turn.endsAt == null || now == null
      ? null
      : Math.max(0, Math.ceil((turn.endsAt - now) / 1000));
  const totalTurns = sequenceFor(
    state.settings,
    state.firstSlot,
    Boolean(state.wildcard),
  ).length;
  const progress = `${state.turnIndex + 1}/${Math.max(totalTurns, 1)}`;
  const timerSlot = mySlot ?? turn.slot;

  if (turn.simultaneous && blind) {
    const mineLocked = Boolean(mySlot && blind.locked[mySlot]);
    return (
      <div
        className={cx(
          "panel flex min-w-[250px] items-center gap-3 px-4 py-3",
          isMine && "border-mint/50",
        )}
      >
        {secondsLeft != null ? (
          <TimerRing
            seconds={secondsLeft}
            total={state.settings.turnSeconds}
            slot={timerSlot}
          />
        ) : (
          <div className="grid size-14 shrink-0 place-items-center rounded-full border border-mint/40 text-mint">
            <Lock className="size-5" />
          </div>
        )}
        <div className="min-w-0">
          <div className="label">
            {blind.stage === "mid" ? "Mid-draft blind bans" : "Blind bans"}
          </div>
          <div className="display text-lg font-bold uppercase leading-tight tracking-wide">
            Both lock
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-fog">
            <span
              className={cx(
                "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono",
                blind.locked.p1
                  ? "border-p1/40 text-p1"
                  : "border-line text-fog",
              )}
            >
              P1 {blind.locked.p1 ? "locked" : `${blind.counts.p1}/${blind.required}`}
            </span>
            <span
              className={cx(
                "inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono",
                blind.locked.p2
                  ? "border-p2/40 text-p2"
                  : "border-line text-fog",
              )}
            >
              P2 {blind.locked.p2 ? "locked" : `${blind.counts.p2}/${blind.required}`}
            </span>
            <span className="font-mono text-fog/70">{progress}</span>
          </div>
          <div className="mt-0.5 text-[11px]">
            {!mySlot ? (
              <span className="text-fog">Spectating</span>
            ) : mineLocked ? (
              <span className="text-fog">Waiting for your opponent…</span>
            ) : (
              <span className="font-semibold text-mint">
                Pick {blind.required} secret ban
                {blind.required === 1 ? "" : "s"}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  }

  const bank = state.timeBanks[turn.slot] ?? 0;
  const activeName =
    state.players.find((p) => p.slot === turn.slot)?.name?.trim() ||
    (turn.slot === "p1" ? "Player 1" : "Player 2");

  return (
    <div
      className={cx(
        "panel flex min-w-[230px] items-center gap-3 px-4 py-3",
        isMine && (turn.slot === "p1" ? "border-p1/50" : "border-p2/50"),
      )}
    >
      {secondsLeft != null ? (
        <TimerRing
          seconds={secondsLeft}
          total={state.settings.turnSeconds}
          slot={turn.slot}
        />
      ) : (
        <div
          className={cx(
            "grid size-14 shrink-0 place-items-center rounded-full border",
            turn.slot === "p1"
              ? "border-p1/40 text-p1"
              : "border-p2/40 text-p2",
          )}
        >
          <Timer className="size-5" />
        </div>
      )}
      <div className="min-w-0">
        <div className="label">{activeName}</div>
        <div className="display text-xl font-bold uppercase leading-tight tracking-wide">
          {turn.kind === "ban" ? "Ban phase" : "Pick phase"}
        </div>
        <div className="mt-0.5 text-[11px] text-fog">
          {isMine ? (
            <span className="font-semibold text-mint">Your move</span>
          ) : (
            <>Waiting for {activeName}</>
          )}
          {bank > 0 ? (
            <>
              <span className="text-fog/50"> · </span>
              <span className="font-mono text-mint">+{bank}s bank</span>
            </>
          ) : null}
          <span className="text-fog/50"> · </span>
          <span className="font-mono">{progress}</span>
        </div>
      </div>
    </div>
  );
}

function TimerRing({
  seconds,
  total,
  slot,
}: {
  seconds: number;
  total: number;
  slot: Slot;
}) {
  const pct = total > 0 ? Math.max(0, Math.min(100, (seconds / total) * 100)) : 0;
  const color = slot === "p1" ? "var(--color-p1)" : "var(--color-p2)";
  const urgent = seconds <= 10;
  return (
    <div
      className="grid size-14 shrink-0 place-items-center rounded-full"
      style={{
        background: `conic-gradient(${urgent ? "var(--color-ban)" : color} ${pct}%, rgba(255,255,255,0.08) 0)`,
      }}
    >
      <div className="grid size-[48px] place-items-center rounded-full bg-panel font-mono text-base font-semibold tabular-nums">
        {seconds}
      </div>
    </div>
  );
}
