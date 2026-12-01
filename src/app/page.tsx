"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  Ban,
  ChevronRight,
  Dices,
  Loader2,
  Lock,
  Repeat,
  Sparkles,
  Swords,
  Timer,
  Users,
} from "lucide-react";
import { PRESETS } from "@/lib/draft";
import { UNITS } from "@/lib/units";
import { Badge, Button, TextInput, cx } from "@/components/ui";

const RULES = [
  { icon: Repeat, label: "Mirror picks" },
  { icon: Dices, label: "First-pick coin flip" },
  { icon: Lock, label: "Blind bans" },
  { icon: Ban, label: "Random bans" },
  { icon: Timer, label: "Time bank" },
  { icon: Sparkles, label: "Forced wildcard" },
  { icon: Swords, label: "Dota-style draft" },
];

export default function HomePage() {
  const router = useRouter();
  const [tab, setTab] = useState<"create" | "join">("create");
  const [name, setName] = useState("");
  const [preset, setPreset] = useState(PRESETS[0].id);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("czn:name");
      if (saved) setName(saved);
    } catch {
      /* ignore */
    }
  }, []);

  async function createRoom() {
    const clean = name.trim();
    if (!clean) {
      setError("Pick a name first — it is what your opponent sees.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const settings =
        PRESETS.find((item) => item.id === preset)?.settings ?? PRESETS[0].settings;
      const response = await fetch("/api/rooms", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ name: clean, settings }),
      });
      const data = await response.json();
      if (!response.ok) {
        setError(data?.error ?? "Could not create the room.");
        return;
      }
      window.localStorage.setItem("czn:name", clean);
      window.localStorage.setItem(
        `czn:room:${data.state.code}`,
        JSON.stringify({ token: data.token, slot: data.slot }),
      );
      router.push(`/room/${data.state.code}`);
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
    }
  }

  function joinRoom() {
    const clean = code
      .toUpperCase()
      .replace(/[^A-Z2-9]/g, "")
      .slice(0, 5);
    if (clean.length < 5) {
      setError("Room codes are 5 characters.");
      return;
    }
    router.push(`/room/${clean}`);
  }

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex max-w-[1200px] items-center justify-between px-5 py-5">
        <div className="flex items-center gap-2.5">
          <LogoMark />
          <div>
            <div className="display text-[13px] font-bold tracking-[0.2em] text-chalk">
              RULES / MATCHMAKER
            </div>
            <div className="text-[10px] uppercase tracking-[0.16em] text-fog">
              Chaos Zero Nightmare
            </div>
          </div>
        </div>
        <a
          href="https://czn.gg/characters/"
          target="_blank"
          rel="noreferrer"
          className="hidden items-center gap-1 text-[11px] text-fog transition hover:text-chalk sm:flex"
        >
          Unit data from czn.gg <ChevronRight className="size-3" />
        </a>
      </header>

      <section className="mx-auto max-w-[1200px] px-5 pb-16 pt-6 sm:pt-12">
        <div className="grid items-start gap-10 lg:grid-cols-[1.1fr_0.9fr]">
          <div>
            <Badge tone="mint">
              <Sparkles className="size-2.5" /> {UNITS.length} units · live pick/ban
            </Badge>

            <h1 className="display mt-4 text-[42px] font-bold leading-[0.95] tracking-tight sm:text-6xl">
              Make the rules.
              <br />
              <span className="text-p1">Then draft.</span>
            </h1>

            <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-fog">
              A two-player room for Chaos Zero Nightmare challenges. Stack
              random bans, roll a class or attribute out of the pool, draft
              units one pick at a time, then take the exact teams into game.
            </p>

            <div className="mt-6 flex flex-wrap gap-2">
              {RULES.map((rule) => (
                <span
                  key={rule.label}
                  className="inline-flex items-center gap-1.5 rounded-full border border-line bg-panel px-3 py-1.5 text-[11px] text-fog"
                >
                  <rule.icon className="size-3 text-p1" />
                  {rule.label}
                </span>
              ))}
            </div>

            <div className="relative mt-8 overflow-hidden">
              <div className="flex gap-2 [mask-image:linear-gradient(to_right,black_60%,transparent)]">
                {UNITS.slice(0, 10).map((unit) => (
                  <div
                    key={unit.id}
                    className="relative h-24 w-16 shrink-0 overflow-hidden rounded-lg border border-line bg-panel"
                  >
                    <img
                      src={unit.image}
                      alt={unit.name}
                      className="size-full object-cover object-top opacity-85"
                    />
                    <div className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-black/90 to-transparent" />
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="panel overflow-hidden">
            <div className="grid grid-cols-2 border-b border-line">
              {(["create", "join"] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    setTab(item);
                    setError(null);
                  }}
                  className={cx(
                    "relative py-3 text-[12px] font-semibold uppercase tracking-[0.14em] transition",
                    tab === item
                      ? "text-chalk"
                      : "text-fog hover:text-chalk/80",
                  )}
                >
                  {item === "create" ? "Create a room" : "Join with code"}
                  {tab === item ? (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 bg-p1" />
                  ) : null}
                </button>
              ))}
            </div>

            <div className="p-5">
              {tab === "create" ? (
                <div className="anim-rise">
                  <label className="label mb-1.5 block" htmlFor="host-name">
                    Your name
                  </label>
                  <TextInput
                    id="host-name"
                    value={name}
                    maxLength={20}
                    placeholder="What should we call you?"
                    onChange={(event) => setName(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") void createRoom();
                    }}
                  />

                  <div className="label mb-2 mt-5">Pick a starting ruleset</div>
                  <div className="space-y-2">
                    {PRESETS.map((item) => {
                      const active = preset === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => setPreset(item.id)}
                          className={cx(
                            "flex w-full items-start gap-3 rounded-xl border p-3 text-left transition",
                            active
                              ? "border-p1/50 bg-p1/[0.06]"
                              : "border-line hover:border-fog/40",
                          )}
                        >
                          <span
                            className={cx(
                              "mt-0.5 grid size-4 shrink-0 place-items-center rounded-full border",
                              active
                                ? "border-p1 bg-p1"
                                : "border-fog/40",
                            )}
                          >
                            {active ? (
                              <span className="size-1.5 rounded-full bg-ink" />
                            ) : null}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-[13px] font-semibold text-chalk">
                              {item.name}
                            </span>
                            <span className="mt-0.5 block text-[11px] leading-snug text-fog">
                              {item.blurb}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  <Button
                    variant="primary"
                    size="lg"
                    className="mt-5 w-full"
                    onClick={createRoom}
                    disabled={busy}
                  >
                    {busy ? <Loader2 className="size-4 animate-spin" /> : <ArrowRight className="size-4" />}
                    Create room
                  </Button>
                  <p className="mt-3 text-center text-[11px] text-fog">
                    No account needed. Rules can be tuned in the room.
                  </p>
                </div>
              ) : (
                <div className="anim-rise">
                  <label className="label mb-1.5 block" htmlFor="room-code">
                    Room code
                  </label>
                  <TextInput
                    id="room-code"
                    value={code}
                    placeholder="ABCDE"
                    autoCapitalize="characters"
                    maxLength={5}
                    className="h-14 text-center font-mono text-2xl tracking-[0.4em]"
                    onChange={(event) =>
                      setCode(
                        event.target.value
                          .toUpperCase()
                          .replace(/[^A-Z2-9]/g, ""),
                      )
                    }
                    onKeyDown={(event) => {
                      if (event.key === "Enter") joinRoom();
                    }}
                  />
                  <Button
                    variant="primary"
                    size="lg"
                    className="mt-4 w-full"
                    onClick={joinRoom}
                  >
                    <Users className="size-4" /> Join the room
                  </Button>
                  <p className="mt-3 text-center text-[11px] text-fog">
                    You will pick a name on the next screen.
                  </p>
                </div>
              )}

              {error ? (
                <div className="mt-3 rounded-lg border border-ban/30 bg-ban/10 px-3 py-2 text-[11px] text-ban">
                  {error}
                </div>
              ) : null}
            </div>
          </div>
        </div>

        <section className="mt-16 grid gap-3 sm:grid-cols-3">
          {[
            {
              step: "01",
              title: "Set the challenge",
              copy: "Random unit bans, class bans, attribute bans, or a pure roulette. Stack them until it hurts.",
            },
            {
              step: "02",
              title: "Draft together",
              copy: "Two players, same board, live. Bans and snake picks with an optional turn timer.",
            },
            {
              step: "03",
              title: "Take it in game",
              copy: "Copy the final teams and banned list, then queue up with exactly those units.",
            },
          ].map((item) => (
            <div key={item.step} className="panel p-4">
              <div className="font-mono text-[10px] text-p1">{item.step}</div>
              <div className="display mt-2 text-sm font-semibold uppercase tracking-wide">
                {item.title}
              </div>
              <p className="mt-1 text-[12px] leading-relaxed text-fog">
                {item.copy}
              </p>
            </div>
          ))}
        </section>
      </section>

      <footer className="border-t border-line/60">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-2 px-5 py-5 text-[10px] text-fog">
          <span>
            Fan-made tool. Not affiliated with Smilegate. Unit art © their
            owners.
          </span>
          <span className="font-mono">CZNRM v0.1</span>
        </div>
      </footer>
    </div>
  );
}

function LogoMark() {
  return (
    <div className="relative grid size-9 place-items-center rounded-xl border border-line bg-panel">
      <span className="absolute size-4 rotate-45 rounded-[3px] border border-p1/80" />
      <span className="absolute size-2 rotate-45 rounded-[2px] border border-p2/80" />
      <span className="size-1 rounded-full bg-mint" />
    </div>
  );
}
