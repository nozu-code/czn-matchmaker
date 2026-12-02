"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  ArrowLeft,
  Ban,
  Check,
  Crown,
  Hourglass,
  Copy,
  Lock,
  Radio,
  RefreshCw,
  Share2,
  Shuffle,
  Swords,
  Timer,
  Users,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { describeRules, occupiedIds, sequenceFor } from "@/lib/draft";
import { eligibleUnits, unitName } from "@/lib/units";
import { getBrowserSupabase } from "@/lib/supabase-browser";
import type {
  Action,
  BlindState,
  DraftSettings,
  RoomState,
  Slot,
} from "@/lib/types";
import { MatchBar } from "./MatchBar";
import { RulesEditor } from "./RulesEditor";
import { UnitGrid } from "./UnitGrid";
import { BannedStrip } from "./BannedStrip";
import { TeamResult } from "./TeamResult";
import { LogFeed } from "./LogFeed";
import { Badge, Button, Spinner, TextInput, cx } from "./ui";

type Session = { token: string; slot: Slot };

export function RoomClient({
  initial,
  realtime,
  supabaseUrl,
  supabaseKey,
}: {
  initial: { state: RoomState; version: number };
  realtime: boolean;
  supabaseUrl?: string;
  supabaseKey?: string;
}) {
  const code = initial.state.code;
  const [state, setState] = useState(initial.state);
  const versionRef = useRef(initial.version);

  const [session, setSession] = useState<Session | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const [name, setName] = useState("");
  const [spectate, setSpectate] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [joining, setJoining] = useState(false);
  const [copied, setCopied] = useState(false);
  const [now, setNow] = useState<number | null>(null);
  const [blindSelection, setBlindSelection] = useState<string[]>([]);
  const [splash, setSplash] = useState<{
    key: string;
    state: RoomState;
    mySlot: Slot | null;
  } | null>(null);

  const settingsDraft = useRef<DraftSettings | null>(null);
  const timeoutGuard = useRef<number | null>(null);
  const splashRef = useRef<string | null>(null);

  /* ---------------------------------------------------------------- */
  /* boot                                                              */
  /* ---------------------------------------------------------------- */

  useEffect(() => {
    setHydrated(true);
    try {
      const raw = window.localStorage.getItem(`czn:room:${code}`);
      if (raw) {
        const parsed = JSON.parse(raw) as Session;
        if (
          parsed?.token &&
          (parsed.slot === "p1" || parsed.slot === "p2")
        ) {
          setSession(parsed);
        }
      }
      setName(window.localStorage.getItem("czn:name") ?? "");
    } catch {
      /* private mode */
    }
  }, [code]);

  useEffect(() => {
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, []);

  /* ---------------------------------------------------------------- */
  /* sync                                                              */
  /* ---------------------------------------------------------------- */

  const apply = useCallback((payload: { state: RoomState; version: number }) => {
    if (typeof payload.version === "number" && payload.version < versionRef.current) {
      return;
    }
    if (typeof payload.version === "number") versionRef.current = payload.version;
    setState(payload.state);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const response = await fetch(`/api/rooms/${code}`, {
        cache: "no-store",
      });
      if (!response.ok) return;
      apply(await response.json());
    } catch {
      /* offline; polling will retry */
    }
  }, [code, apply]);

  useEffect(() => {
    const id = window.setInterval(refresh, 3500);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  useEffect(() => {
    if (!realtime) return;
    const client = getBrowserSupabase(supabaseUrl, supabaseKey);
    if (!client) return;

    const channel = client
      .channel(`room:${code}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "rooms",
          filter: `code=eq.${code}`,
        },
        (payload: { new?: { state?: RoomState; version?: number } }) => {
          const row = payload.new;
          if (row?.state && typeof row.version === "number") {
            apply({ state: row.state, version: row.version });
          }
        },
      )
      .subscribe();

    return () => {
      void client.removeChannel(channel);
    };
  }, [realtime, code, apply, supabaseUrl, supabaseKey]);

  /* ---------------------------------------------------------------- */
  /* actions                                                           */
  /* ---------------------------------------------------------------- */

  const act = useCallback(
    async (action: Action) => {
      if (!session) return;
      setBusy(true);
      try {
        const response = await fetch(`/api/rooms/${code}/action`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-player-token": session.token,
          },
          body: JSON.stringify(action),
        });
        const data = await response.json();
        if (!response.ok) {
          setNotice(data?.error ?? "That action did not go through.");
          if (String(data?.error ?? "").includes("Join the room")) {
            window.localStorage.removeItem(`czn:room:${code}`);
            setSession(null);
          }
          return;
        }
        apply(data);
      } catch {
        setNotice("Network hiccup. Try that again.");
      } finally {
        setBusy(false);
      }
    },
    [code, session, apply],
  );

  async function joinAsPlayer() {
    const clean = name.trim();
    if (!clean) {
      setNotice("Enter a name first.");
      return;
    }
    setJoining(true);
    try {
      const response = await fetch(`/api/rooms/${code}/join`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: clean }),
      });
      const data = await response.json();
      if (!response.ok) {
        setNotice(data?.error ?? "Could not join this room.");
        if (String(data?.error ?? "").includes("full")) setSpectate(true);
        return;
      }
      const next: Session = { token: data.token, slot: data.slot };
      window.localStorage.setItem(`czn:room:${code}`, JSON.stringify(next));
      window.localStorage.setItem("czn:name", clean);
      setSession(next);
      apply(data);
    } catch {
      setNotice("Network hiccup. Try joining again.");
    } finally {
      setJoining(false);
    }
  }

  /* ---------------------------------------------------------------- */
  /* derived                                                           */
  /* ---------------------------------------------------------------- */

  const mySlot = session?.slot ?? null;
  const myPlayer = state.players.find((p) => p.slot === mySlot) ?? null;
  const isHost = Boolean(myPlayer?.host);
  const p2 = state.players.find((p) => p.slot === "p2");
  const turn = state.turn;
  const blind = state.blind;
  const isBlind = Boolean(turn?.simultaneous && blind);
  const myLocked = Boolean(
    isBlind && mySlot && blind ? blind.locked[mySlot] : false,
  );
  const canBlindAct = Boolean(isBlind && mySlot && !myLocked);
  const isMyTurn = isBlind
    ? canBlindAct
    : Boolean(turn && mySlot && turn.slot === mySlot) &&
      state.phase !== "done" &&
      state.phase !== "lobby";
  const secondsLeft =
    turn?.endsAt != null && now != null
      ? Math.max(0, Math.ceil((turn.endsAt - now) / 1000))
      : null;
  const timedOut = secondsLeft === 0;
  const blindKey = `${state.turnIndex}:${blind?.stage ?? ""}:${
    blind?.required ?? 0
  }`;
  const activeName = turn
    ? state.players.find((p) => p.slot === turn.slot)?.name?.trim() ||
      (turn.slot === "p1" ? "Player 1" : "Player 2")
    : "";
  const splashKey =
    state.phase === "lobby"
      ? "lobby"
      : state.phase === "done"
        ? "done"
        : turn?.simultaneous && blind
          ? `blind:${blind.stage}:${state.turnIndex}`
          : turn
            ? `${turn.kind}:${state.turnIndex}:${turn.slot}`
            : `phase:${state.phase}`;

  const poolIds = useMemo(() => {
    if (state.pool.length > 0) return new Set(state.pool);
    return new Set(eligibleUnits(state.settings).map((u) => u.id));
  }, [state.pool, state.settings]);

  const taken = useMemo(() => occupiedIds(state), [state]);

  /* ---------------------------------------------------------------- */
  /* timer enforcement / toasts                                        */
  /* ---------------------------------------------------------------- */

  useEffect(() => {
    setBlindSelection([]);
  }, [blindKey]);

  useEffect(() => {
    if (myLocked) setBlindSelection([]);
  }, [myLocked]);

  useEffect(() => {
    if (splashRef.current === null) {
      splashRef.current = splashKey;
      return;
    }
    if (splashRef.current === splashKey) return;
    splashRef.current = splashKey;
    if (state.phase === "lobby") {
      setSplash(null);
      return;
    }
    setSplash({ key: splashKey, state, mySlot });
  }, [splashKey, state, mySlot]);

  useEffect(() => {
    if (!splash) return;
    const id = window.setTimeout(() => setSplash(null), 1800);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSplash(null);
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener("keydown", onKey);
    };
  }, [splash]);

  useEffect(() => {
    if (!turn?.endsAt || !myPlayer || now == null) return;
    if (now < turn.endsAt) return;
    if (!turn.simultaneous && turn.slot !== mySlot) return;
    if (timeoutGuard.current === turn.endsAt) return;
    timeoutGuard.current = turn.endsAt;
    void act({ type: "timeout" });
  }, [now, turn, mySlot, myPlayer, act]);

  useEffect(() => {
    if (!notice) return;
    const id = window.setTimeout(() => setNotice(null), 4500);
    return () => window.clearTimeout(id);
  }, [notice]);

  async function copyInvite() {
    try {
      await navigator.clipboard.writeText(
        `${window.location.origin}/room/${code}`,
      );
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setNotice("Could not copy. Select the code manually.");
    }
  }

  function handleSettings(next: DraftSettings) {
    settingsDraft.current = next;
    void act({ type: "settings", settings: next });
  }

  function startMatch() {
    void act({
      type: "start",
      settings: settingsDraft.current ?? state.settings,
    });
  }

  function toggleBlind(unitId: string) {
    if (!canBlindAct || !blind) return;
    if (blindSelection.includes(unitId)) {
      setBlindSelection((current) => current.filter((id) => id !== unitId));
      return;
    }
    if (blindSelection.length >= blind.required) {
      setNotice(
        `You can lock ${blind.required} ban${
          blind.required === 1 ? "" : "s"
        } this round.`,
      );
      return;
    }
    setBlindSelection((current) => [...current, unitId]);
  }

  function lockBlind() {
    if (!blind || blindSelection.length !== blind.required) return;
    void act({ type: "blindBans", unitIds: blindSelection });
  }

  /* ---------------------------------------------------------------- */
  /* render                                                            */
  /* ---------------------------------------------------------------- */

  const showJoin =
    hydrated && !session && !p2 && !spectate && state.phase === "lobby";
  const spectator = hydrated && !session && Boolean(p2);

  return (
    <div className="min-h-dvh">
      <header className="sticky top-0 z-30 border-b border-line/70 bg-ink/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1500px] items-center gap-2 px-3 py-2.5 sm:px-5">
          <Link
            href="/"
            className="group flex items-center gap-2 text-fog transition hover:text-chalk"
            aria-label="Back to lobby"
          >
            <span className="grid size-8 place-items-center rounded-lg border border-line bg-panel">
              <ArrowLeft className="size-4" />
            </span>
            <span className="display hidden text-[12px] font-bold tracking-[0.18em] sm:block">
              RULES / MATCHMAKER
            </span>
          </Link>

          <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
            <div className="flex h-8 items-center rounded-lg border border-line bg-panel px-2.5">
              <span className="font-mono text-[13px] font-semibold tracking-[0.24em] text-chalk">
                {code}
              </span>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={copyInvite}
              aria-label="Copy invite link"
            >
              {copied ? (
                <Check className="size-3.5 text-mint" />
              ) : (
                <Share2 className="size-3.5" />
              )}
              <span className="hidden md:inline">
                {copied ? "Copied" : "Invite"}
              </span>
            </Button>
            <span className="hidden sm:inline-flex">
              <PhaseBadge phase={state.phase} />
            </span>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1500px] px-3 pb-16 pt-3 sm:px-5">
        <MatchBar state={state} now={now} mySlot={mySlot} />

        {spectator ? (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-panel px-3 py-2 text-[12px] text-fog">
            <Users className="size-3.5" />
            This room is full — you are watching the draft.
            <span className="ml-auto hidden items-center gap-1 text-fog/70 sm:flex">
              {realtime ? (
                <>
                  <Wifi className="size-3" /> live
                </>
              ) : (
                <>
                  <WifiOff className="size-3" /> polling
                </>
              )}
            </span>
          </div>
        ) : null}

        <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,1fr)_350px]">
          <div className="flex min-w-0 flex-col gap-3">
            {state.phase === "lobby" ? (
              <>
                <LobbyPanel
                  state={state}
                  isHost={isHost}
                  isPlayer={Boolean(myPlayer)}
                  mySlot={mySlot}
                  busy={busy}
                  onReady={() =>
                    myPlayer &&
                    act({ type: "ready", ready: !myPlayer.ready })
                  }
                  onStart={startMatch}
                  onCopy={copyInvite}
                  copied={copied}
                />

                {isHost ? (
                  <RulesEditor
                    settings={state.settings}
                    editable
                    onChange={handleSettings}
                    onDraft={(next) => {
                      settingsDraft.current = next;
                    }}
                  />
                ) : (
                  <RulesSummary state={state} />
                )}

                <div>
                  <div className="mb-2 flex items-center justify-between px-1">
                    <span className="label">Pool preview</span>
                    <span className="font-mono text-[11px] text-fog">
                      {eligibleUnits(state.settings).length} units
                    </span>
                  </div>
                  <UnitGrid
                    state={state}
                    canAct={false}
                    actionKind={null}
                    onSelect={() => {}}
                    poolIds={poolIds}
                  />
                </div>
              </>
            ) : state.phase === "done" ? (
              <>
                <TeamResult
                  state={state}
                  isHost={isHost}
                  busy={busy}
                  onRematch={() => act({ type: "reset" })}
                />
                <BannedStrip state={state} />
              </>
            ) : (
              <>
                {isBlind && blind ? (
                  <BlindBanBar
                    blind={blind}
                    mySlot={mySlot}
                    secondsLeft={secondsLeft}
                    timedOut={timedOut}
                    canAct={canBlindAct}
                    myLocked={myLocked}
                    selection={blindSelection}
                    busy={busy}
                    onToggle={toggleBlind}
                    onLock={lockBlind}
                    onTimeout={() => act({ type: "timeout" })}
                  />
                ) : (
                  <div className="panel flex flex-wrap items-center gap-3 p-3">
                    <span
                      className={cx(
                        "size-2 rounded-full",
                        turn?.slot === "p1" ? "bg-p1" : "bg-p2",
                        isMyTurn && "animate-pulse",
                      )}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold">
                        {isMyTurn
                          ? `Your turn · ${
                              turn?.kind === "ban"
                                ? "ban a unit"
                                : "pick a unit"
                            }`
                          : `${activeName} is ${
                              turn?.kind === "ban" ? "banning" : "picking"
                            }`}
                      </div>
                      <div className="mt-0.5 text-[11px] text-fog">
                        {secondsLeft != null
                          ? timedOut
                            ? "Time is up — rolling a random unit."
                            : `${secondsLeft}s left`
                          : "No timer on this room"}
                        {turn && state.timeBanks[turn.slot] > 0
                          ? ` · +${state.timeBanks[turn.slot]}s bank`
                          : ""}
                        {" · "}
                        {state.pool.length - taken.size} units left
                      </div>
                    </div>
                    {isMyTurn ? (
                      <Button
                        variant={turn?.slot === "p1" ? "p1" : "p2"}
                        size="sm"
                        onClick={() => act({ type: "randomSelect" })}
                        disabled={busy}
                      >
                        <Shuffle className="size-3.5" />
                        Random {turn?.kind}
                      </Button>
                    ) : myPlayer && timedOut ? (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => act({ type: "timeout" })}
                      >
                        <Timer className="size-3.5" /> Roll for them
                      </Button>
                    ) : (
                      <Badge tone="neutral">
                        <Hourglass className="size-2.5" /> waiting
                      </Badge>
                    )}
                  </div>
                )}

                <BannedStrip state={state} />

                <UnitGrid
                  state={state}
                  canAct={isMyTurn}
                  actionKind={turn?.kind ?? null}
                  actorSlot={isBlind ? mySlot : turn?.slot ?? null}
                  selectedIds={isBlind ? blindSelection : undefined}
                  selectionLimit={isBlind ? blind?.required : undefined}
                  onSelect={
                    isBlind
                      ? toggleBlind
                      : (unitId) => act({ type: "select", unitId })
                  }
                  poolIds={poolIds}
                />
              </>
            )}
          </div>

          <aside className="flex min-w-0 flex-col gap-3 lg:sticky lg:top-[70px] lg:self-start">
            {state.phase !== "lobby" ? <RulesSummary state={state} /> : null}
            <LogFeed state={state} />
            <div className="panel flex items-center justify-between px-3 py-2.5 text-[11px] text-fog">
              <span className="flex items-center gap-1.5">
                {realtime ? (
                  <>
                    <Wifi className="size-3 text-mint" /> live updates
                  </>
                ) : (
                  <>
                    <WifiOff className="size-3 text-p1" /> polling every 3.5s
                  </>
                )}
              </span>
              <span className="font-mono">v{versionRef.current}</span>
            </div>
          </aside>
        </div>
      </main>

      {showJoin ? (
        <JoinOverlay
          code={code}
          hostName={
            state.players.find((p) => p.slot === "p1")?.name ?? "The host"
          }
          name={name}
          onName={setName}
          onJoin={joinAsPlayer}
          joining={joining}
          onWatch={() => setSpectate(true)}
        />
      ) : null}

      {notice ? (
        <div className="fixed inset-x-0 bottom-5 z-50 flex justify-center px-4">
          <div className="anim-rise flex items-center gap-2 rounded-xl border border-ban/40 bg-[#1a0d11] px-4 py-2.5 text-[12px] text-ban shadow-2xl">
            {notice}
          </div>
        </div>
      ) : null}

      {splash ? (
        <PhaseSplash
          key={splash.key}
          state={splash.state}
          mySlot={splash.mySlot}
          onDismiss={() => setSplash(null)}
        />
      ) : null}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function PhaseBadge({ phase }: { phase: RoomState["phase"] }) {
  const map: Record<
    RoomState["phase"],
    { label: string; tone: "neutral" | "p1" | "p2" | "ban" | "mint" }
  > = {
    lobby: { label: "lobby", tone: "neutral" },
    bans: { label: "ban phase", tone: "ban" },
    picks: { label: "pick phase", tone: "p2" },
    done: { label: "complete", tone: "mint" },
  };
  const item = map[phase];
  return <Badge tone={item.tone}>{item.label}</Badge>;
}

function PhaseSplash({
  state,
  mySlot,
  onDismiss,
}: {
  state: RoomState;
  mySlot: Slot | null;
  onDismiss: () => void;
}) {
  const turn = state.turn;
  const blind = state.blind;
  const isBlind = Boolean(turn?.simultaneous && blind);
  const done = state.phase === "done";
  const slot = turn?.slot ?? null;
  const color = done || isBlind
    ? "#6ff0c0"
    : slot === "p1"
      ? "#f5a65b"
      : "#59c8ff";

  const nameFor = (value: Slot) =>
    state.players.find((p) => p.slot === value)?.name?.trim() ||
    (value === "p1" ? "Player 1" : "Player 2");

  const isMine = Boolean(slot && slot === mySlot);
  const acting = slot ? nameFor(slot) : "";
  const initial = (value: string) =>
    value.trim().charAt(0).toUpperCase() || "?";
  const totalTurns = Math.max(
    sequenceFor(state.settings, state.firstSlot, Boolean(state.wildcard))
      .length,
    1,
  );
  const progress = `${Math.min(
    state.turnIndex + 1,
    totalTurns,
  )} / ${totalTurns}`;

  const title = done
    ? "Draft complete"
    : isBlind
      ? "Blind bans"
      : turn?.kind === "ban"
        ? "Ban phase"
        : "Pick phase";
  const eyebrow = done
    ? "All teams locked"
    : isBlind
      ? blind?.stage === "mid"
        ? "Mid-draft · both players lock"
        : "Opening · both players lock"
      : `Turn ${progress}`;
  const subtitle = done
    ? `${nameFor("p1")} vs ${nameFor("p2")} — lineups are locked in.`
    : isBlind
      ? mySlot
        ? `Pick ${blind?.required} ban${
            blind?.required === 1 ? "" : "s"
          } and lock. Your opponent can't see them.`
        : "Both players are locking in secret. Overlapping bans collapse into one."
      : isMine
        ? `Your move — choose a unit to ${
            turn?.kind === "ban" ? "ban" : "pick"
          }.`
        : `${acting} is choosing a unit to ${
            turn?.kind === "ban" ? "ban" : "pick"
          }.`;

  return (
    <div
      role="status"
      aria-live="assertive"
      aria-label={`${title}. ${subtitle}`}
      onClick={onDismiss}
      className="fixed inset-0 z-[80] cursor-pointer select-none overflow-y-auto overflow-x-hidden bg-ink/95 backdrop-blur-md"
    >
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background: `radial-gradient(circle at 50% 40%, ${color}1f, transparent 58%)`,
        }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 size-[min(125vw,960px)] -translate-x-1/2 -translate-y-1/2 rounded-full border"
        style={{ borderColor: `${color}1f` }}
      />
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 size-[min(82vw,620px)] -translate-x-1/2 -translate-y-1/2 rounded-full border"
        style={{ borderColor: `${color}2e` }}
      />

      <div className="relative flex min-h-full flex-col items-center justify-center px-4 py-6 text-center">
        <div className="anim-splash relative flex w-full max-w-4xl flex-col items-center">
          <div className="flex items-center gap-2 text-fog sm:gap-3">
            <span
              className="hidden h-px w-8 sm:block"
              style={{ background: `${color}66` }}
            />
            <span className="text-[9px] font-semibold uppercase tracking-[0.24em] sm:text-[10px] sm:tracking-[0.42em]">
              {eyebrow}
            </span>
            <span
              className="hidden h-px w-8 sm:block"
              style={{ background: `${color}66` }}
            />
          </div>

          <div
            className="mt-4 grid size-12 place-items-center rounded-2xl border sm:mt-6 sm:size-16"
            style={{
              borderColor: `${color}55`,
              background: `${color}14`,
              color,
            }}
          >
            {done ? (
              <Check className="size-5 sm:size-7" />
            ) : isBlind ? (
              <Lock className="size-5 sm:size-7" />
            ) : turn?.kind === "ban" ? (
              <Ban className="size-5 sm:size-7" />
            ) : (
              <Swords className="size-5 sm:size-7" />
            )}
          </div>

          <h1
            className="display mt-3 max-w-full text-balance text-[clamp(2.25rem,min(12vw,14vh),8.5rem)] font-black uppercase leading-[0.82] tracking-tight sm:mt-5"
            style={{ color, textShadow: `0 0 90px ${color}55` }}
          >
            {title}
          </h1>

          {done ? null : isBlind && blind ? (
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 sm:mt-7 sm:gap-2.5">
              {(["p1", "p2"] as Slot[]).map((value) => {
                const locked = Boolean(blind.locked[value]);
                const you = value === mySlot;
                const tone = value === "p1" ? "#f5a65b" : "#59c8ff";
                const label = nameFor(value);
                return (
                  <div
                    key={value}
                    className="flex items-center gap-2 rounded-xl border bg-panel/80 px-3 py-2 text-left sm:gap-2.5 sm:rounded-2xl sm:px-3.5 sm:py-2.5"
                    style={{ borderColor: `${tone}55` }}
                  >
                    <span
                      className="grid size-8 place-items-center rounded-lg border font-display text-sm font-bold sm:size-9"
                      style={{
                        borderColor: `${tone}55`,
                        background: `${tone}18`,
                        color: tone,
                      }}
                    >
                      {initial(label)}
                    </span>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="max-w-[104px] truncate text-sm font-semibold text-chalk sm:max-w-[140px]">
                          {label}
                        </span>
                        <span
                          className="font-mono text-[9px] font-bold uppercase tracking-[0.14em]"
                          style={{ color: tone }}
                        >
                          {value === "p1" ? "P1" : "P2"}
                        </span>
                        {you ? (
                          <span className="rounded border border-mint/40 bg-mint/10 px-1 py-0.5 text-[8px] font-bold uppercase tracking-[0.12em] text-mint">
                            you
                          </span>
                        ) : null}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1 text-[11px] text-fog">
                        {locked ? (
                          <>
                            <Lock className="size-2.5 text-mint" /> locked in
                          </>
                        ) : (
                          <>
                            <Hourglass className="size-2.5" /> choosing…
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div
              className="mt-4 flex items-center gap-2.5 rounded-xl border bg-panel/80 px-3 py-2.5 text-left sm:mt-7 sm:gap-3 sm:rounded-2xl sm:px-4 sm:py-3"
              style={{ borderColor: `${color}55` }}
            >
              <span
                className="grid size-9 place-items-center rounded-xl border font-display text-base font-bold sm:size-11 sm:text-lg"
                style={{
                  borderColor: `${color}55`,
                  background: `${color}18`,
                  color,
                }}
              >
                {initial(acting)}
              </span>
              <div>
                <div className="flex items-center gap-2">
                  <span className="max-w-[150px] truncate text-sm font-semibold text-chalk sm:max-w-[200px] sm:text-base">
                    {acting}
                  </span>
                  <span
                    className="font-mono text-[10px] font-bold uppercase tracking-[0.16em]"
                    style={{ color }}
                  >
                    {slot === "p1" ? "P1" : "P2"}
                  </span>
                  {isMine ? (
                    <span className="rounded border border-mint/40 bg-mint/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.12em] text-mint">
                      you
                    </span>
                  ) : null}
                </div>
                <div className="mt-0.5 text-[11px] text-fog">
                  {isMine ? "On the clock" : "Opponent's turn"}
                </div>
              </div>
            </div>
          )}

          <p className="mt-3 max-w-md px-1 text-[12px] leading-snug text-fog sm:mt-5 sm:text-[13px] sm:leading-relaxed">
            {subtitle}
          </p>

          <div className="mt-5 flex flex-col items-center gap-1.5 sm:mt-8 sm:gap-2">
            <div className="h-0.5 w-32 overflow-hidden rounded-full bg-line sm:w-40">
              <span
                className="anim-splash-bar block h-full w-full rounded-full"
                style={{ background: color }}
              />
            </div>
            <span className="text-[9px] uppercase tracking-[0.24em] text-fog/60 sm:text-[10px] sm:tracking-[0.3em]">
              Tap to continue
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}

function LobbyPanel({
  state,
  isHost,
  isPlayer,
  mySlot,
  busy,
  onReady,
  onStart,
  onCopy,
  copied,
}: {
  state: RoomState;
  isHost: boolean;
  isPlayer: boolean;
  mySlot: Slot | null;
  busy: boolean;
  onReady: () => void;
  onStart: () => void;
  onCopy: () => void;
  copied: boolean;
}) {
  const p1 = state.players.find((p) => p.slot === "p1");
  const p2 = state.players.find((p) => p.slot === "p2");
  const me = state.players.find((p) => p.slot === mySlot);
  const bothPresent = Boolean(p1 && p2);
  const allReady = bothPresent && state.players.every((p) => p.ready);
  const ready = Boolean(me?.ready);

  return (
    <div className="panel relative overflow-hidden p-4">
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-p1/50 to-transparent" />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="label">Room {state.code}</div>
          <h1 className="display mt-1 text-xl font-bold tracking-wide">
            {bothPresent ? "Both players in" : "Waiting for a challenger"}
          </h1>
          <p className="mt-1 text-[12px] text-fog">
            {bothPresent
              ? allReady
                ? "Rules set. Start the draft when you are ready."
                : "Hit ready — the host starts the draft."
              : "Send the invite link. Player 2 joins in one click."}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={onCopy}>
            {copied ? (
              <Check className="size-3.5 text-mint" />
            ) : (
              <Copy className="size-3.5" />
            )}
            {copied ? "Link copied" : "Copy invite"}
          </Button>
          {isPlayer ? (
            <Button
              variant={ready ? "outline" : "primary"}
              size="md"
              onClick={onReady}
              disabled={busy}
            >
              {ready ? "Not ready" : "I'm ready"}
            </Button>
          ) : null}
          {isHost ? (
            <Button
              variant="primary"
              size="md"
              onClick={onStart}
              disabled={!allReady || busy}
              title={
                allReady ? "Start the match" : "Both players must be ready"
              }
            >
              {busy ? <Spinner /> : <Radio className="size-3.5" />}
              Start match
            </Button>
          ) : null}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-fog">
        <PlayerPill name={p1?.name ?? "P1"} slot="p1" ready={Boolean(p1?.ready)} />
        <PlayerPill name={p2?.name ?? "open slot"} slot="p2" ready={Boolean(p2?.ready)} />
        <span className="ml-auto flex items-center gap-1.5">
          <Crown className="size-3 text-[#e8c98a]" /> host{" "}
          {p1?.name ?? "P1"}
        </span>
      </div>
    </div>
  );
}

function PlayerPill({
  name,
  slot,
  ready,
}: {
  name: string;
  slot: Slot;
  ready: boolean;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1",
        slot === "p1"
          ? "border-p1/30 bg-p1/5 text-p1"
          : "border-p2/30 bg-p2/5 text-p2",
      )}
    >
      <span className={ready ? "size-1.5 rounded-full bg-mint" : "size-1.5 rounded-full bg-fog/40"} />
      {name}
    </span>
  );
}

function RulesSummary({ state }: { state: RoomState }) {
  const parts = describeRules(state.settings);
  const poolCount = state.pool.length || eligibleUnits(state.settings).length;

  return (
    <div className="panel p-4">
      <div className="mb-2 flex items-center justify-between">
        <span className="label">Rules</span>
        <span className="font-mono text-[10px] text-fog">
          seed {state.seed}
        </span>
      </div>
      <ul className="space-y-1.5">
        {parts.map((part) => (
          <li key={part} className="flex gap-2 text-[12px] text-fog">
            <span className="mt-1.5 size-1 shrink-0 rounded-full bg-fog/50" />
            {part}
          </li>
        ))}
      </ul>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <div className="rounded-lg border border-line bg-ink/50 px-2.5 py-2">
          <div className="label">pool</div>
          <div className="mt-0.5 font-mono text-sm text-chalk">
            {poolCount}
          </div>
        </div>
        <div className="rounded-lg border border-line bg-ink/50 px-2.5 py-2">
          <div className="label">mode</div>
          <div className="mt-0.5 text-[12px] font-medium text-chalk">
            {state.settings.pickMode === "random" ? "Auto roll" : "Player draft"}
          </div>
        </div>
      </div>
      {state.bans.units.length ? (
        <p className="mt-2.5 text-[11px] leading-snug text-fog">
          {state.bans.units.length} unit
          {state.bans.units.length === 1 ? "" : "s"} banned so far ·{" "}
          {state.bans.units.slice(0, 3).map(unitName).join(", ")}
          {state.bans.units.length > 3 ? "…" : ""}
        </p>
      ) : null}
    </div>
  );
}

function BlindBanBar({
  blind,
  mySlot,
  secondsLeft,
  timedOut,
  canAct,
  myLocked,
  selection,
  busy,
  onToggle,
  onLock,
  onTimeout,
}: {
  blind: BlindState;
  mySlot: Slot | null;
  secondsLeft: number | null;
  timedOut: boolean;
  canAct: boolean;
  myLocked: boolean;
  selection: string[];
  busy: boolean;
  onToggle: (unitId: string) => void;
  onLock: () => void;
  onTimeout: () => void;
}) {
  const required = blind.required;
  const full = selection.length === required;

  return (
    <div className="panel p-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="grid size-10 shrink-0 place-items-center rounded-xl border border-mint/30 bg-mint/10 text-mint">
          <Lock className="size-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold">
            {blind.stage === "mid" ? "Mid-draft blind bans" : "Blind bans"}
          </div>
          <div className="mt-0.5 text-[11px] text-fog">
            {secondsLeft != null
              ? timedOut
                ? "Time is up — unresolved bans will lock at random."
                : `${secondsLeft}s left`
              : "No timer on this room"}
            {" · "}Hidden until both players lock · duplicates collapse.
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
            <span
              className={cx(
                "rounded border px-1.5 py-0.5 font-mono",
                blind.locked.p1
                  ? "border-p1/40 text-p1"
                  : "border-line text-fog",
              )}
            >
              P1 {blind.locked.p1 ? "locked" : `${blind.counts.p1}/${required}`}
            </span>
            <span
              className={cx(
                "rounded border px-1.5 py-0.5 font-mono",
                blind.locked.p2
                  ? "border-p2/40 text-p2"
                  : "border-line text-fog",
              )}
            >
              P2 {blind.locked.p2 ? "locked" : `${blind.counts.p2}/${required}`}
            </span>
            {canAct ? (
              <span className="font-mono text-mint">
                {selection.length}/{required} selected
              </span>
            ) : null}
          </div>
        </div>

        {canAct ? (
          <Button
            size="sm"
            variant="primary"
            onClick={onLock}
            disabled={busy || !full}
          >
            <Lock className="size-3.5" />
            Lock {required} ban{required === 1 ? "" : "s"}
          </Button>
        ) : myLocked ? (
          <Badge tone="mint">
            <Lock className="size-2.5" /> locked
          </Badge>
        ) : timedOut && mySlot ? (
          <Button size="sm" variant="outline" onClick={onTimeout}>
            <Timer className="size-3.5" /> Resolve random
          </Button>
        ) : (
          <Badge tone="neutral">
            <Hourglass className="size-2.5" />
            {mySlot ? "waiting" : "spectating"}
          </Badge>
        )}
      </div>

      {canAct && selection.length > 0 ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-line/60 pt-2">
          <span className="label mr-1">Your secret picks</span>
          {selection.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => onToggle(id)}
              className="inline-flex items-center gap-1 rounded-full border border-mint/30 bg-mint/5 px-2 py-0.5 text-[11px] text-mint transition hover:bg-mint/10"
            >
              <Ban className="size-2.5" />
              {unitName(id)}
              <X className="size-2.5 opacity-70" />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function JoinOverlay({
  code,
  hostName,
  name,
  onName,
  onJoin,
  joining,
  onWatch,
}: {
  code: string;
  hostName: string;
  name: string;
  onName: (value: string) => void;
  onJoin: () => void;
  joining: boolean;
  onWatch: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-ink/80 p-4 backdrop-blur-sm">
      <div className="panel anim-rise w-full max-w-sm overflow-hidden">
        <div className="border-b border-line px-5 py-4">
          <div className="label">Room {code}</div>
          <h2 className="display mt-1 text-2xl font-bold tracking-wide">
            Take the other seat
          </h2>
          <p className="mt-1 text-[12px] text-fog">
            {hostName} is waiting. You can also just watch the draft.
          </p>
        </div>
        <div className="px-5 py-4">
          <label className="label mb-1.5 block" htmlFor="player-name">
            Your name
          </label>
          <TextInput
            id="player-name"
            autoFocus
            maxLength={20}
            value={name}
            placeholder="e.g. Longe"
            onChange={(event) => onName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") onJoin();
            }}
          />
          <Button
            variant="primary"
            size="lg"
            className="mt-3 w-full"
            onClick={onJoin}
            disabled={joining || name.trim().length === 0}
          >
            {joining ? <Spinner /> : <RefreshCw className="size-4" />}
            Join player 2
          </Button>
          <button
            type="button"
            onClick={onWatch}
            className="mt-3 w-full text-[11px] text-fog transition hover:text-chalk"
          >
            Watch as spectator
          </button>
        </div>
      </div>
    </div>
  );
}
