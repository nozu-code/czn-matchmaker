import { CLASSES, ATTRIBUTES, UNITS, UNIT_BY_ID, eligibleUnits } from "./units";
import type {
  Action,
  DraftSettings,
  LogEntry,
  RoomState,
  Secrets,
  Slot,
  Turn,
} from "./types";

export class RuleError extends Error {}

export const DEFAULT_SETTINGS: DraftSettings = {
  rounds: 3,
  bansPerPlayer: 2,
  randomUnitBans: 0,
  randomClassBans: 1,
  randomAttributeBans: 0,
  turnSeconds: 45,
  pickMode: "choose",
  classes: [],
  attributes: [],
};

export const PRESETS: {
  id: string;
  name: string;
  blurb: string;
  settings: DraftSettings;
}[] = [
  {
    id: "standard",
    name: "Standard draft",
    blurb: "2 bans each, snake picks, one random class ban. The default duel.",
    settings: {
      ...DEFAULT_SETTINGS,
      rounds: 3,
      bansPerPlayer: 2,
      randomClassBans: 1,
      turnSeconds: 45,
    },
  },
  {
    id: "chaos",
    name: "Chaos roll",
    blurb: "Classes and attributes get banned at random before you even pick.",
    settings: {
      ...DEFAULT_SETTINGS,
      rounds: 4,
      bansPerPlayer: 0,
      randomUnitBans: 2,
      randomClassBans: 2,
      randomAttributeBans: 2,
      turnSeconds: 60,
    },
  },
  {
    id: "roulette",
    name: "Pure roulette",
    blurb: "No drafting. Everything is rolled, teams are revealed at the end.",
    settings: {
      ...DEFAULT_SETTINGS,
      rounds: 3,
      bansPerPlayer: 0,
      randomUnitBans: 6,
      randomClassBans: 1,
      randomAttributeBans: 0,
      turnSeconds: 0,
      pickMode: "random",
    },
  },
];

/* ------------------------------------------------------------------ */
/* randomness                                                          */
/* ------------------------------------------------------------------ */

function hash32(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return (h ^ (h >>> 16)) >>> 0;
}

/**
 * Deterministic draw: every roll is a pure function of (seed, cursor).
 * Both players can replay the whole match from the seed alone.
 */
function draw(state: RoomState): number {
  const value = hash32(`${state.seed}:${state.rngCursor}`) / 4294967296;
  state.rngCursor += 1;
  return value;
}

function pickN<T>(state: RoomState, items: T[], count: number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(draw(state) * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy.slice(0, clamp(count, 0, copy.length));
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

export function newSeed(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function newToken(): string {
  return (
    globalThis.crypto?.randomUUID?.() ??
    `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
  );
}

export const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function newCode(): string {
  let code = "";
  for (let i = 0; i < 5; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

/* ------------------------------------------------------------------ */
/* settings                                                            */
/* ------------------------------------------------------------------ */

export function sanitizeSettings(
  input: Partial<DraftSettings> | undefined,
  base: DraftSettings = DEFAULT_SETTINGS,
): DraftSettings {
  const s: DraftSettings = { ...base, ...(input ?? {}) };
  return {
    rounds: clamp(Math.round(Number(s.rounds) || 0), 0, 8),
    bansPerPlayer: clamp(Math.round(Number(s.bansPerPlayer) || 0), 0, 6),
    randomUnitBans: clamp(
      Math.round(Number(s.randomUnitBans) || 0),
      0,
      30,
    ),
    randomClassBans: clamp(
      Math.round(Number(s.randomClassBans) || 0),
      0,
      Math.max(0, CLASSES.length - 1),
    ),
    randomAttributeBans: clamp(
      Math.round(Number(s.randomAttributeBans) || 0),
      0,
      Math.max(0, ATTRIBUTES.length - 1),
    ),
    turnSeconds: clamp(Math.round(Number(s.turnSeconds) || 0), 0, 300),
    pickMode: s.pickMode === "random" ? "random" : "choose",
    classes: (s.classes ?? []).filter((c) => CLASSES.includes(c)),
    attributes: (s.attributes ?? []).filter((a) => ATTRIBUTES.includes(a)),
  };
}

export function sequenceFor(settings: DraftSettings): Turn[] {
  const turns: Turn[] = [];
  for (let i = 0; i < settings.bansPerPlayer; i++) {
    turns.push({ kind: "ban", slot: "p1", endsAt: null });
    turns.push({ kind: "ban", slot: "p2", endsAt: null });
  }
  // Dota-style snake: 1-2-2-1-1-2 ...
  for (let r = 0; r < settings.rounds; r++) {
    const first: Slot = r % 2 === 0 ? "p1" : "p2";
    const second: Slot = first === "p1" ? "p2" : "p1";
    turns.push({ kind: "pick", slot: first, endsAt: null });
    turns.push({ kind: "pick", slot: second, endsAt: null });
  }
  return turns;
}

/* ------------------------------------------------------------------ */
/* room lifecycle                                                      */
/* ------------------------------------------------------------------ */

export function createRoom(
  code: string,
  hostName: string,
  settings: Partial<DraftSettings> | undefined,
  now = Date.now(),
): { state: RoomState; secrets: Secrets } {
  const cleanName = sanitizeName(hostName) || "Player 1";
  const state: RoomState = {
    code,
    seed: newSeed(),
    createdAt: now,
    updatedAt: now,
    phase: "lobby",
    players: [
      { slot: "p1", name: cleanName, host: true, ready: false, joinedAt: now },
    ],
    settings: sanitizeSettings(settings),
    pool: [],
    bans: { units: [], classes: [], attributes: [] },
    picks: { p1: [], p2: [] },
    turn: null,
    turnIndex: 0,
    rngCursor: 0,
    log: [logEntry(now, "join", null, `${cleanName} opened the room.`)],
  };
  return { state, secrets: { p1: newToken() } };
}

export function addPlayer(
  state: RoomState,
  name: string,
  now = Date.now(),
): RoomState {
  const next = clone(state);
  if (next.players.some((p) => p.slot === "p2")) {
    throw new RuleError("This room is already full.");
  }
  const cleanName = sanitizeName(name) || "Player 2";
  next.players.push({
    slot: "p2",
    name: cleanName,
    host: false,
    ready: false,
    joinedAt: now,
  });
  next.updatedAt = now;
  pushLog(next, logEntry(now, "join", "p2", `${cleanName} joined.`));
  return next;
}

export function sanitizeName(name: unknown): string {
  return String(name ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 20);
}

/* ------------------------------------------------------------------ */
/* actions                                                             */
/* ------------------------------------------------------------------ */

export function applyAction(
  state: RoomState,
  action: Action,
  slot: Slot | null,
  now = Date.now(),
): RoomState {
  const next = clone(state);
  next.updatedAt = now;

  switch (action.type) {
    case "settings": {
      requireHost(next, slot);
      if (next.phase !== "lobby") {
        throw new RuleError("Rules are locked once the match starts.");
      }
      next.settings = sanitizeSettings(action.settings, next.settings);
      break;
    }
    case "ready": {
      requirePlayer(next, slot);
      const player = next.players.find((p) => p.slot === slot)!;
      player.ready = Boolean(action.ready);
      pushLog(
        next,
        logEntry(
          now,
          "ready",
          slot,
          `${player.name} ${player.ready ? "is ready." : "is not ready."}`,
        ),
      );
      break;
    }
    case "rename": {
      requirePlayer(next, slot);
      const player = next.players.find((p) => p.slot === slot)!;
      const name = sanitizeName(action.name);
      if (!name) throw new RuleError("Pick a name first.");
      player.name = name;
      pushLog(next, logEntry(now, "system", slot, `${name} changed their name.`));
      break;
    }
    case "start": {
      requireHost(next, slot);
      if (action.settings) {
        next.settings = sanitizeSettings(action.settings, next.settings);
      }
      startMatch(next, now);
      break;
    }
    case "select": {
      requirePlayer(next, slot);
      const turn = next.turn;
      if (!turn) throw new RuleError("The draft is not running.");
      if (turn.slot !== slot) throw new RuleError("It is not your turn.");
      const unitId = String(action.unitId ?? "");
      if (!UNIT_BY_ID.has(unitId)) throw new RuleError("Unknown unit.");
      if (!next.pool.includes(unitId)) {
        throw new RuleError("That unit is not in the pool.");
      }
      if (isTaken(next, unitId)) throw new RuleError("That unit is taken.");
      selectUnit(next, turn.slot, unitId, now, "pick");
      break;
    }
    case "randomSelect": {
      requirePlayer(next, slot);
      const turn = next.turn;
      if (!turn) throw new RuleError("The draft is not running.");
      if (turn.slot !== slot) throw new RuleError("It is not your turn.");
      rollFor(next, slot, now, "roll");
      break;
    }
    case "timeout": {
      requirePlayer(next, slot);
      const turn = next.turn;
      if (!turn || turn.endsAt == null) {
        throw new RuleError("There is no timer running.");
      }
      if (now < turn.endsAt) throw new RuleError("The timer is still running.");
      rollFor(next, turn.slot, now, "timeout");
      break;
    }
    case "reset": {
      requireHost(next, slot);
      resetMatch(next, now);
      break;
    }
    default:
      throw new RuleError("Unknown action.");
  }

  return next;
}

function startMatch(state: RoomState, now: number): void {
  if (state.phase !== "lobby") throw new RuleError("The match already started.");
  if (state.players.length < 2) throw new RuleError("Waiting for player 2.");
  if (!state.players.every((p) => p.ready)) {
    throw new RuleError("Both players need to be ready.");
  }

  const settings = state.settings;
  const base = eligibleUnits(settings);
  if (base.length === 0) throw new RuleError("That filter leaves no units.");

  const classes = unique(base.map((u) => u.class));
  const attributes = unique(base.map((u) => u.attribute));

  state.bans = {
    units: [],
    classes: pickN(
      state,
      classes,
      Math.min(settings.randomClassBans, classes.length - 1),
    ),
    attributes: pickN(
      state,
      attributes,
      Math.min(settings.randomAttributeBans, attributes.length - 1),
    ),
  };

  let pool = base.filter(
    (u) =>
      !state.bans.classes.includes(u.class) &&
      !state.bans.attributes.includes(u.attribute),
  );

  const picksPerSide = settings.rounds;
  const requiredPicks = picksPerSide * 2;
  const maxUnitBans = Math.max(0, pool.length - requiredPicks - 1);
  const rolledBans = pickN(
    state,
    pool.map((u) => u.id),
    Math.min(settings.randomUnitBans, maxUnitBans),
  );
  state.bans.units = rolledBans;
  pool = pool.filter((u) => !state.bans.units.includes(u.id));

  if (pool.length < requiredPicks) {
    throw new RuleError(
      `Not enough units left for ${requiredPicks} picks. Loosen the rules.`,
    );
  }

  state.pool = pool.map((u) => u.id);
  state.picks = { p1: [], p2: [] };
  state.turnIndex = 0;
  state.phase = "bans";
  pushLog(
    state,
    logEntry(
      now,
      "start",
      null,
      `Match started · seed ${state.seed} · ${pool.length} units in pool.`,
    ),
  );

  if (state.bans.classes.length || state.bans.attributes.length) {
    pushLog(
      state,
      logEntry(
        now,
        "system",
        null,
        [
          state.bans.classes.length
            ? `Class ban: ${state.bans.classes.join(", ")}`
            : "",
          state.bans.attributes.length
            ? `Attribute ban: ${state.bans.attributes.join(", ")}`
            : "",
        ]
          .filter(Boolean)
          .join(" · "),
      ),
    );
  }
  if (state.bans.units.length) {
    pushLog(
      state,
      logEntry(
        now,
        "system",
        null,
        `Random unit bans: ${state.bans.units.map(unitLabel).join(", ")}`,
      ),
    );
  }

  const sequence = sequenceFor(settings);
  if (sequence.length === 0) {
    state.turn = null;
    state.phase = "done";
    pushLog(state, logEntry(now, "system", null, "All units rolled."));
    return;
  }

  setTurn(state, 0, now);
  autoResolveRandomPicks(state, now);
}

function resetMatch(state: RoomState, now: number): void {
  state.phase = "lobby";
  state.seed = newSeed();
  state.pool = [];
  state.bans = { units: [], classes: [], attributes: [] };
  state.picks = { p1: [], p2: [] };
  state.turn = null;
  state.turnIndex = 0;
  state.rngCursor = 0;
  state.players = state.players.map((p) => ({
    ...p,
    ready: p.host,
  }));
  state.log = [
    logEntry(now, "reset", null, "Room reset. Rules can be edited again."),
  ];
}

function setTurn(state: RoomState, index: number, now: number): void {
  const sequence = sequenceFor(state.settings);
  state.turnIndex = index;
  if (index >= sequence.length) {
    state.turn = null;
    state.phase = "done";
    pushLog(
      state,
      logEntry(now, "system", null, "Draft complete. Check the final teams."),
    );
    return;
  }
  const turn = sequence[index];
  state.turn = {
    ...turn,
    endsAt:
      state.settings.turnSeconds > 0
        ? now + state.settings.turnSeconds * 1000
        : null,
  };
  state.phase = turn.kind === "ban" ? "bans" : "picks";
}

function autoResolveRandomPicks(state: RoomState, now: number): void {
  let guard = 0;
  while (
    state.turn &&
    state.turn.kind === "pick" &&
    state.settings.pickMode === "random" &&
    guard++ < 64
  ) {
    rollFor(state, state.turn.slot, now, "roll");
  }
}

function rollFor(
  state: RoomState,
  slot: Slot,
  now: number,
  via: "roll" | "timeout",
): void {
  const available = availableUnits(state);
  if (available.length === 0) throw new RuleError("No units left to roll.");
  const picked = available[Math.floor(draw(state) * available.length)];
  const player = state.players.find((p) => p.slot === slot);
  const label = via === "timeout" ? "timer ran out" : "rolled";
  pushLog(
    state,
    logEntry(
      now,
      via,
      slot,
      `${player?.name ?? slot} ${label} ${unitLabel(picked)}.`,
      picked,
    ),
  );
  applySelection(state, slot, picked, now);
}

function selectUnit(
  state: RoomState,
  slot: Slot,
  unitId: string,
  now: number,
  via: "pick" | "ban",
): void {
  const turn = state.turn;
  if (!turn) return;
  const player = state.players.find((p) => p.slot === slot);
  const verb = turn.kind === "ban" ? "banned" : "picked";
  pushLog(
    state,
    logEntry(
      now,
      turn.kind,
      slot,
      `${player?.name ?? slot} ${verb} ${unitLabel(unitId)}.`,
      unitId,
    ),
  );
  applySelection(state, slot, unitId, now);
}

function applySelection(
  state: RoomState,
  slot: Slot,
  unitId: string,
  now: number,
): void {
  const turn = state.turn;
  if (!turn) return;
  if (turn.kind === "ban") {
    state.bans.units.push(unitId);
  } else {
    state.picks[slot].push(unitId);
  }
  setTurn(state, state.turnIndex + 1, now);
  if (state.phase !== "done") autoResolveRandomPicks(state, now);
}

function availableUnits(state: RoomState): string[] {
  const taken = new Set([
    ...state.bans.units,
    ...state.picks.p1,
    ...state.picks.p2,
  ]);
  return state.pool.filter((id) => !taken.has(id));
}

function isTaken(state: RoomState, unitId: string): boolean {
  return (
    state.bans.units.includes(unitId) ||
    state.picks.p1.includes(unitId) ||
    state.picks.p2.includes(unitId)
  );
}

/* ------------------------------------------------------------------ */
/* helpers                                                             */
/* ------------------------------------------------------------------ */

export function occupiedIds(state: RoomState): Set<string> {
  return new Set([
    ...state.bans.units,
    ...state.picks.p1,
    ...state.picks.p2,
  ]);
}

export function unitLabel(id: string): string {
  return UNIT_BY_ID.get(id)?.name ?? id;
}

export function playerFor(state: RoomState, token: string | null): Slot | null {
  if (!token) return null;
  return null;
}

function requireHost(state: RoomState, slot: Slot | null): void {
  const player = state.players.find((p) => p.slot === slot);
  if (!player?.host) throw new RuleError("Only the host can do that.");
}

function requirePlayer(state: RoomState, slot: Slot | null): void {
  if (!slot || !state.players.some((p) => p.slot === slot)) {
    throw new RuleError("Join the room first.");
  }
}

function unique<T>(items: T[]): T[] {
  return Array.from(new Set(items));
}

function logEntry(
  at: number,
  kind: LogEntry["kind"],
  slot: Slot | null,
  text: string,
  unitId?: string,
): LogEntry {
  return {
    id: `${at.toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    at,
    kind,
    slot,
    text,
    ...(unitId ? { unitId } : {}),
  };
}

function pushLog(state: RoomState, entry: LogEntry): void {
  state.log.push(entry);
  if (state.log.length > 120) state.log.splice(0, state.log.length - 120);
}

function clone(state: RoomState): RoomState {
  return structuredClone(state);
}

export function slotFromToken(
  secrets: Secrets,
  token: string | null | undefined,
): Slot | null {
  if (!token) return null;
  if (secrets.p1 && secrets.p1 === token) return "p1";
  if (secrets.p2 && secrets.p2 === token) return "p2";
  return null;
}

export function describeRules(settings: DraftSettings): string[] {
  const parts: string[] = [];
  if (settings.bansPerPlayer > 0) {
    parts.push(`${settings.bansPerPlayer} ban${settings.bansPerPlayer > 1 ? "s" : ""} each`);
  }
  if (settings.rounds > 0) {
    parts.push(
      settings.pickMode === "random"
        ? `${settings.rounds} random units each`
        : `${settings.rounds} picks each`,
    );
  }
  if (settings.randomUnitBans > 0) parts.push(`${settings.randomUnitBans} random unit bans`);
  if (settings.randomClassBans > 0) parts.push(`${settings.randomClassBans} class ban${settings.randomClassBans > 1 ? "s" : ""}`);
  if (settings.randomAttributeBans > 0) parts.push(`${settings.randomAttributeBans} attribute ban${settings.randomAttributeBans > 1 ? "s" : ""}`);
  if (settings.classes.length) parts.push(`${settings.classes.join(" / ")} only`);
  if (settings.attributes.length) parts.push(`${settings.attributes.join(" / ")} only`);
  if (settings.turnSeconds > 0) parts.push(`${settings.turnSeconds}s per turn`);
  return parts;
}

export function totalUnits(): number {
  return UNITS.length;
}
