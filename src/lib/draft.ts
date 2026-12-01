import {
  CLASSES,
  ATTRIBUTES,
  FOUR_STAR_COST,
  UNITS,
  UNIT_BY_ID,
  eligibleUnits,
  unitCost,
} from "./units";
import type {
  Action,
  BlindBans,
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
  midBansPerPlayer: 0,
  blindBans: false,
  mirrorPicks: false,
  firstPick: "host",
  reserveSeconds: 0,
  maxPerClass: 0,
  maxPerAttribute: 0,
  minAttributes: 0,
  pointBudget: 0,
  wildcard: false,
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
    id: "captains",
    name: "Captain's mode",
    blurb:
      "Blind bans, a coin flip for first pick, mid-draft bans, and a 30s time bank.",
    settings: {
      ...DEFAULT_SETTINGS,
      rounds: 3,
      bansPerPlayer: 2,
      midBansPerPlayer: 1,
      blindBans: true,
      firstPick: "random",
      reserveSeconds: 30,
      randomClassBans: 0,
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
    id: "budget",
    name: "Budget brawl",
    blurb:
      "Mirror picks, a forced wildcard, class caps, and a tight 3-point budget.",
    settings: {
      ...DEFAULT_SETTINGS,
      rounds: 3,
      bansPerPlayer: 1,
      mirrorPicks: true,
      wildcard: true,
      maxPerClass: 1,
      maxPerAttribute: 2,
      minAttributes: 2,
      pointBudget: 3,
      randomClassBans: 0,
      turnSeconds: 45,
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
  const rounds = clamp(Math.round(Number(s.rounds) || 0), 0, 8);
  return {
    rounds,
    bansPerPlayer: clamp(Math.round(Number(s.bansPerPlayer) || 0), 0, 6),
    midBansPerPlayer: clamp(
      Math.round(Number(s.midBansPerPlayer) || 0),
      0,
      4,
    ),
    blindBans: Boolean(s.blindBans),
    mirrorPicks: Boolean(s.mirrorPicks),
    firstPick:
      s.firstPick === "guest" || s.firstPick === "random"
        ? s.firstPick
        : "host",
    reserveSeconds: clamp(Math.round(Number(s.reserveSeconds) || 0), 0, 120),
    maxPerClass: clamp(Math.round(Number(s.maxPerClass) || 0), 0, 8),
    maxPerAttribute: clamp(
      Math.round(Number(s.maxPerAttribute) || 0),
      0,
      8,
    ),
    minAttributes: clamp(
      Math.round(Number(s.minAttributes) || 0),
      0,
      Math.min(5, rounds),
    ),
    pointBudget: clamp(Math.round(Number(s.pointBudget) || 0), 0, 30),
    wildcard: Boolean(s.wildcard),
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
    classes: Array.isArray(s.classes)
      ? s.classes.filter((c) => CLASSES.includes(c))
      : [],
    attributes: Array.isArray(s.attributes)
      ? s.attributes.filter((a) => ATTRIBUTES.includes(a))
      : [],
  };
}

/** Mid-draft bans only happen when there is still a pick after them. */
export function midBansActive(settings: DraftSettings): boolean {
  return settings.midBansPerPlayer > 0 && draftPickCount(settings) > 2;
}

export function draftPickCount(settings: DraftSettings): number {
  return Math.max(0, settings.rounds - (settings.wildcard ? 1 : 0));
}

export function interactiveBanCount(settings: DraftSettings): number {
  const mid = midBansActive(settings) ? settings.midBansPerPlayer * 2 : 0;
  return settings.bansPerPlayer * 2 + mid;
}

export function requiredDistinctUnits(settings: DraftSettings): number {
  const picks = draftPickCount(settings);
  const drafted = settings.mirrorPicks ? picks : picks * 2;
  return (settings.wildcard ? 1 : 0) + drafted;
}

/** Conservative pool requirement used by the rule editor. */
export function requiredPoolSize(settings: DraftSettings): number {
  return (
    requiredDistinctUnits(settings) +
    interactiveBanCount(settings) +
    settings.randomUnitBans +
    1
  );
}

export function sequenceFor(
  settings: DraftSettings,
  firstSlot: Slot = "p1",
  wildcard = false,
): Turn[] {
  const turns: Turn[] = [];
  const secondSlot: Slot = firstSlot === "p1" ? "p2" : "p1";
  const pickRounds = Math.max(0, settings.rounds - (wildcard ? 1 : 0));

  if (settings.bansPerPlayer > 0) {
    if (settings.blindBans) {
      turns.push({
        kind: "ban",
        slot: firstSlot,
        endsAt: null,
        simultaneous: true,
        required: settings.bansPerPlayer,
        stage: "initial",
      });
    } else {
      for (let i = 0; i < settings.bansPerPlayer; i++) {
        turns.push({
          kind: "ban",
          slot: i % 2 === 0 ? firstSlot : secondSlot,
          endsAt: null,
          stage: "initial",
        });
      }
    }
  }

  const midAfter = Math.min(2, pickRounds);
  for (let r = 0; r < pickRounds; r++) {
    const first: Slot = r % 2 === 0 ? firstSlot : secondSlot;
    const second: Slot = first === "p1" ? "p2" : "p1";
    turns.push({ kind: "pick", slot: first, endsAt: null });
    turns.push({ kind: "pick", slot: second, endsAt: null });

    if (midBansActive(settings) && r === midAfter - 1 && r < pickRounds - 1) {
      if (settings.blindBans) {
        turns.push({
          kind: "ban",
          slot: firstSlot,
          endsAt: null,
          simultaneous: true,
          required: settings.midBansPerPlayer,
          stage: "mid",
        });
      } else {
        for (let i = 0; i < settings.midBansPerPlayer; i++) {
          turns.push({
            kind: "ban",
            slot: i % 2 === 0 ? firstSlot : secondSlot,
            endsAt: null,
            stage: "mid",
          });
        }
      }
    }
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
    firstSlot: "p1",
    timeBanks: { p1: 0, p2: 0 },
    wildcard: null,
    blind: null,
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

/** Fill in fields added after a room was created (old file / DB rows). */
export function normalizeState(state: RoomState): RoomState {
  const next = clone(state);
  next.settings = sanitizeSettings(next.settings);
  next.firstSlot = next.firstSlot === "p2" ? "p2" : "p1";
  next.timeBanks = {
    p1: Math.max(0, Number(next.timeBanks?.p1) || 0),
    p2: Math.max(0, Number(next.timeBanks?.p2) || 0),
  };
  next.wildcard = next.wildcard ?? null;
  if (next.blind && typeof next.blind === "object") {
    const raw = next.blind;
    next.blind = {
      stage: raw.stage === "mid" ? "mid" : "initial",
      required: Math.max(0, Number(raw.required) || 0),
      locked: {
        p1: Boolean(raw.locked?.p1),
        p2: Boolean(raw.locked?.p2),
      },
      counts: {
        p1: Math.max(0, Number(raw.counts?.p1) || 0),
        p2: Math.max(0, Number(raw.counts?.p2) || 0),
      },
    };
  } else {
    next.blind = null;
  }
  return next;
}

/* ------------------------------------------------------------------ */
/* actions                                                             */
/* ------------------------------------------------------------------ */

export function applyAction(
  state: RoomState,
  action: Action,
  slot: Slot | null,
  now = Date.now(),
  secrets: Secrets = {},
): { state: RoomState; secrets?: Secrets } {
  const next = normalizeState(state);
  next.updatedAt = now;
  let secretsPatch: Secrets | undefined;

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
      secretsPatch = { blind: null };
      break;
    }
    case "select": {
      requirePlayer(next, slot);
      const turn = next.turn;
      if (!turn) throw new RuleError("The draft is not running.");
      if (turn.simultaneous) {
        throw new RuleError("Lock your bans in the blind ban panel.");
      }
      if (turn.slot !== slot) throw new RuleError("It is not your turn.");
      const unitId = String(action.unitId ?? "");
      const reason =
        turn.kind === "ban"
          ? banBlockReason(next, unitId)
          : pickBlockReason(next, turn.slot, unitId);
      if (reason) throw new RuleError(reason);
      selectUnit(next, turn.slot, unitId, now, turn.kind);
      break;
    }
    case "randomSelect": {
      requirePlayer(next, slot);
      const turn = next.turn;
      if (!turn) throw new RuleError("The draft is not running.");
      if (turn.simultaneous) {
        throw new RuleError("Both players lock bans at the same time.");
      }
      if (turn.slot !== slot) throw new RuleError("It is not your turn.");
      rollFor(next, slot, now, "roll");
      break;
    }
    case "blindBans": {
      requirePlayer(next, slot);
      const turn = next.turn;
      const blind = next.blind;
      if (!turn?.simultaneous || !blind) {
        throw new RuleError("There is no blind ban phase running.");
      }
      if (blind.locked[slot]) throw new RuleError("Your bans are already locked.");
      const ids = cleanBlindIds(action.unitIds);
      if (ids.length !== blind.required) {
        throw new RuleError(
          `Lock exactly ${blind.required} ban${blind.required === 1 ? "" : "s"}.`,
        );
      }
      for (const id of ids) {
        const reason = banBlockReason(next, id);
        if (reason) throw new RuleError(reason);
      }

      const current: BlindBans = secrets.blind
        ? { p1: [...secrets.blind.p1], p2: [...secrets.blind.p2] }
        : { p1: [], p2: [] };
      current[slot] = ids;
      blind.locked[slot] = true;
      blind.counts[slot] = ids.length;

      const player = next.players.find((p) => p.slot === slot);
      pushLog(
        next,
        logEntry(
          now,
          "blind",
          slot,
          `${player?.name ?? slot} locked ${ids.length} ban${
            ids.length === 1 ? "" : "s"
          }.`,
        ),
      );

      secretsPatch = { blind: current };
      if (blind.locked.p1 && blind.locked.p2) {
        resolveBlindBans(next, current, now);
        secretsPatch = { blind: null };
      }
      break;
    }
    case "timeout": {
      requirePlayer(next, slot);
      const turn = next.turn;
      if (!turn || turn.endsAt == null) {
        throw new RuleError("There is no timer running.");
      }
      if (now < turn.endsAt) throw new RuleError("The timer is still running.");

      if (turn.simultaneous) {
        const blind = next.blind;
        if (!blind) throw new RuleError("There is no blind ban phase running.");
        const current: BlindBans = secrets.blind
          ? { p1: [...secrets.blind.p1], p2: [...secrets.blind.p2] }
          : { p1: [], p2: [] };
        const available = availableForBan(next);
        for (const side of ["p1", "p2"] as Slot[]) {
          if (blind.locked[side]) continue;
          const ids = pickN(next, available, blind.required);
          current[side] = ids;
          blind.locked[side] = true;
          blind.counts[side] = ids.length;
          const player = next.players.find((p) => p.slot === side);
          pushLog(
            next,
            logEntry(
              now,
              "timeout",
              side,
              `${player?.name ?? side} timed out — bans locked at random.`,
            ),
          );
        }
        secretsPatch = { blind: current };
        if (blind.locked.p1 && blind.locked.p2) {
          resolveBlindBans(next, current, now);
          secretsPatch = { blind: null };
        }
        break;
      }

      const bank = next.timeBanks[turn.slot] ?? 0;
      if (bank > 0) {
        next.timeBanks[turn.slot] = 0;
        next.turn = { ...turn, endsAt: now + bank * 1000 };
        const player = next.players.find((p) => p.slot === turn.slot);
        pushLog(
          next,
          logEntry(
            now,
            "timeout",
            turn.slot,
            `${player?.name ?? turn.slot} spent their ${bank}s time bank.`,
          ),
        );
      } else {
        rollFor(next, turn.slot, now, "timeout");
      }
      break;
    }
    case "reset": {
      requireHost(next, slot);
      resetMatch(next, now);
      secretsPatch = { blind: null };
      break;
    }
    default:
      throw new RuleError("Unknown action.");
  }

  return { state: next, secrets: secretsPatch };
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
      Math.min(settings.randomClassBans, Math.max(0, classes.length - 1)),
    ),
    attributes: pickN(
      state,
      attributes,
      Math.min(
        settings.randomAttributeBans,
        Math.max(0, attributes.length - 1),
      ),
    ),
  };

  let pool = base.filter(
    (u) =>
      !state.bans.classes.includes(u.class) &&
      !state.bans.attributes.includes(u.attribute),
  );

  const picksPerSide = draftPickCount(settings);
  const requiredDistinct = requiredDistinctUnits(settings);
  const interactiveBans = interactiveBanCount(settings);
  const maxUnitBans = Math.max(
    0,
    pool.length - requiredDistinct - interactiveBans - 1,
  );
  const rolledBans = pickN(
    state,
    pool.map((u) => u.id),
    Math.min(settings.randomUnitBans, maxUnitBans),
  );
  state.bans.units = rolledBans;
  pool = pool.filter((u) => !state.bans.units.includes(u.id));

  if (pool.length < requiredDistinct + interactiveBans) {
    throw new RuleError(
      `Not enough units left for ${requiredDistinct} picks and ${interactiveBans} bans. Loosen the rules.`,
    );
  }

  state.pool = pool.map((u) => u.id);
  state.picks = { p1: [], p2: [] };
  state.wildcard = null;

  if (settings.wildcard && pool.length > 0) {
    const wildcard = pool[Math.floor(draw(state) * pool.length)];
    state.wildcard = wildcard.id;
    state.picks.p1.push(wildcard.id);
    state.picks.p2.push(wildcard.id);
  }

  if (settings.pointBudget > 0 && picksPerSide > 0) {
    if (settings.pointBudget < picksPerSide) {
      throw new RuleError(
        `A ${settings.pointBudget}-point budget cannot cover ${picksPerSide} draft picks (minimum 1 point each).`,
      );
    }
    const draftPool = pool.filter((u) => u.id !== state.wildcard);
    const costs = draftPool.map((u) => unitCost(u)).sort((a, b) => a - b);
    const needed = settings.mirrorPicks ? picksPerSide : picksPerSide * 2;
    const cheapest = costs
      .slice(0, needed)
      .reduce((sum, cost) => sum + cost, 0);
    const totalBudget = settings.mirrorPicks
      ? settings.pointBudget
      : settings.pointBudget * 2;
    if (cheapest > totalBudget) {
      throw new RuleError("Not enough low-cost units for that point budget.");
    }
  }

  state.firstSlot = resolveFirstSlot(state);
  state.timeBanks = {
    p1: settings.reserveSeconds,
    p2: settings.reserveSeconds,
  };
  state.blind = null;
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

  const firstPlayer = state.players.find((p) => p.slot === state.firstSlot);
  pushLog(
    state,
    logEntry(
      now,
      "system",
      null,
      `${settings.firstPick === "random" ? "Coin flip: " : ""}${
        firstPlayer?.name ?? state.firstSlot
      } gets the first ban and first pick.`,
    ),
  );

  if (state.wildcard) {
    pushLog(
      state,
      logEntry(
        now,
        "system",
        null,
        `Forced wildcard: ${unitLabel(state.wildcard)} — both teams include it.`,
        state.wildcard,
      ),
    );
  }

  const sequence = sequenceFor(
    settings,
    state.firstSlot,
    Boolean(state.wildcard),
  );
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
  state.firstSlot = "p1";
  state.timeBanks = { p1: 0, p2: 0 };
  state.wildcard = null;
  state.blind = null;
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

function resolveFirstSlot(state: RoomState): Slot {
  if (state.settings.firstPick === "guest") return "p2";
  if (state.settings.firstPick === "host") return "p1";
  return draw(state) < 0.5 ? "p1" : "p2";
}

function setTurn(state: RoomState, index: number, now: number): void {
  const sequence = sequenceFor(
    state.settings,
    state.firstSlot,
    Boolean(state.wildcard),
  );
  state.turnIndex = index;
  if (index >= sequence.length) {
    state.turn = null;
    state.phase = "done";
    state.blind = null;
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
  state.blind = turn.simultaneous
    ? {
        stage: turn.stage ?? "initial",
        required: turn.required ?? 0,
        locked: { p1: false, p2: false },
        counts: { p1: 0, p2: 0 },
      }
    : null;
}

function autoResolveRandomPicks(state: RoomState, now: number): void {
  let guard = 0;
  while (
    state.turn &&
    state.turn.kind === "pick" &&
    !state.turn.simultaneous &&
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
  const turn = state.turn;
  const available =
    turn?.kind === "ban"
      ? availableForBan(state)
      : availableForSlot(state, slot);
  if (available.length === 0) {
    throw new RuleError(
      turn?.kind === "ban" ? "No units left to ban." : "No legal units left.",
    );
  }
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
  kind: "pick" | "ban",
): void {
  const player = state.players.find((p) => p.slot === slot);
  const verb = kind === "ban" ? "banned" : "picked";
  pushLog(
    state,
    logEntry(
      now,
      kind,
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

function cleanBlindIds(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  return Array.from(new Set(input.map((id) => String(id ?? ""))));
}

function resolveBlindBans(
  state: RoomState,
  blind: BlindBans,
  now: number,
): void {
  const submitted = [...blind.p1, ...blind.p2];
  const uniqueIds = Array.from(new Set(submitted));
  const known = new Set([
    ...state.bans.units,
    ...state.picks.p1,
    ...state.picks.p2,
  ]);
  const added = uniqueIds.filter((id) => !known.has(id));
  state.bans.units.push(...added);
  state.blind = null;
  pushLog(
    state,
    logEntry(
      now,
      "blind",
      null,
      `Bans revealed: ${
        added.length ? added.map(unitLabel).join(", ") : "none"
      }${uniqueIds.length < submitted.length ? " (duplicate ban collapsed)" : ""}.`,
    ),
  );
  setTurn(state, state.turnIndex + 1, now);
  if (state.phase !== "done") autoResolveRandomPicks(state, now);
}

/* ------------------------------------------------------------------ */
/* availability & composition                                          */
/* ------------------------------------------------------------------ */

function otherSlot(slot: Slot): Slot {
  return slot === "p1" ? "p2" : "p1";
}

export function banBlockReason(
  state: RoomState,
  unitId: string,
): string | null {
  if (!UNIT_BY_ID.has(unitId)) return "Unknown unit.";
  if (!state.pool.includes(unitId)) return "That unit is not in the pool.";
  if (state.bans.units.includes(unitId)) return "That unit is already banned.";
  if (state.picks.p1.includes(unitId) || state.picks.p2.includes(unitId)) {
    return "That unit is already picked.";
  }
  return null;
}

export function availableForBan(state: RoomState): string[] {
  return state.pool.filter((id) => banBlockReason(state, id) === null);
}

export function pickBlockReason(
  state: RoomState,
  slot: Slot,
  unitId: string,
): string | null {
  const unit = UNIT_BY_ID.get(unitId);
  if (!unit) return "Unknown unit.";
  if (!state.pool.includes(unitId)) return "That unit is not in the pool.";
  if (state.bans.units.includes(unitId)) return "That unit is banned.";
  if (state.picks[slot].includes(unitId)) return "You already picked that unit.";
  if (
    !state.settings.mirrorPicks &&
    state.picks[otherSlot(slot)].includes(unitId)
  ) {
    return "That unit is already picked.";
  }

  const composed = state.picks[slot].filter((id) => id !== state.wildcard);

  if (state.settings.maxPerClass > 0) {
    const count = composed.filter(
      (id) => UNIT_BY_ID.get(id)?.class === unit.class,
    ).length;
    if (count >= state.settings.maxPerClass) {
      return `You already have ${count} ${unit.class} unit${
        count === 1 ? "" : "s"
      } (cap ${state.settings.maxPerClass}).`;
    }
  }

  if (state.settings.maxPerAttribute > 0) {
    const count = composed.filter(
      (id) => UNIT_BY_ID.get(id)?.attribute === unit.attribute,
    ).length;
    if (count >= state.settings.maxPerAttribute) {
      return `You already have ${count} ${unit.attribute} unit${
        count === 1 ? "" : "s"
      } (cap ${state.settings.maxPerAttribute}).`;
    }
  }

  if (state.settings.minAttributes > 0) {
    const attributes = new Set<string>();
    for (const id of state.picks[slot]) {
      const picked = UNIT_BY_ID.get(id);
      if (picked) attributes.add(picked.attribute);
    }
    attributes.add(unit.attribute);
    const remaining = Math.max(
      0,
      state.settings.rounds - state.picks[slot].length - 1,
    );
    if (attributes.size + remaining < state.settings.minAttributes) {
      return `You need at least ${state.settings.minAttributes} different attributes across ${state.settings.rounds} units.`;
    }
  }

  if (state.settings.pointBudget > 0) {
    const spent = teamPoints(state, slot);
    const cost = unitCost(unit);
    const remainingPicks = Math.max(
      0,
      draftPickCount(state.settings) - composed.length - 1,
    );
    if (
      spent + cost + remainingPicks * FOUR_STAR_COST >
      state.settings.pointBudget
    ) {
      return `That would exceed your ${state.settings.pointBudget}-point budget once the remaining picks are filled.`;
    }
  }

  return null;
}

export function availableForSlot(state: RoomState, slot: Slot): string[] {
  return state.pool.filter(
    (id) => pickBlockReason(state, slot, id) === null,
  );
}

export function teamPoints(state: RoomState, slot: Slot): number {
  return state.picks[slot]
    .filter((id) => id !== state.wildcard)
    .reduce((sum, id) => sum + unitCost(id), 0);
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

function requireHost(state: RoomState, slot: Slot | null): void {
  const player = state.players.find((p) => p.slot === slot);
  if (!player?.host) throw new RuleError("Only the host can do that.");
}

function requirePlayer(
  state: RoomState,
  slot: Slot | null,
): asserts slot is Slot {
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
  parts.push(
    settings.firstPick === "guest"
      ? "Guest gets first ban/pick"
      : settings.firstPick === "random"
        ? "Coin flip for first ban/pick"
        : "Host gets first ban/pick",
  );
  if (settings.bansPerPlayer > 0) {
    parts.push(
      `${settings.bansPerPlayer} ban${
        settings.bansPerPlayer > 1 ? "s" : ""
      } each${settings.blindBans ? " · blind" : ""}`,
    );
  }
  if (midBansActive(settings)) {
    parts.push(
      `${settings.midBansPerPlayer} mid-draft ban${
        settings.midBansPerPlayer > 1 ? "s" : ""
      } each`,
    );
  }
  if (settings.rounds > 0) {
    parts.push(
      settings.pickMode === "random"
        ? `${settings.rounds} random units each`
        : `${settings.rounds} picks each`,
    );
  }
  if (settings.mirrorPicks) parts.push("Mirror picks");
  if (settings.wildcard) parts.push("1 forced wildcard");
  if (settings.randomUnitBans > 0) {
    parts.push(`${settings.randomUnitBans} random unit bans`);
  }
  if (settings.randomClassBans > 0) {
    parts.push(
      `${settings.randomClassBans} class ban${
        settings.randomClassBans > 1 ? "s" : ""
      }`,
    );
  }
  if (settings.randomAttributeBans > 0) {
    parts.push(
      `${settings.randomAttributeBans} attribute ban${
        settings.randomAttributeBans > 1 ? "s" : ""
      }`,
    );
  }
  if (settings.classes.length) {
    parts.push(`${settings.classes.join(" / ")} only`);
  }
  if (settings.attributes.length) {
    parts.push(`${settings.attributes.join(" / ")} only`);
  }
  if (settings.maxPerClass > 0) {
    parts.push(`Max ${settings.maxPerClass} per class`);
  }
  if (settings.maxPerAttribute > 0) {
    parts.push(`Max ${settings.maxPerAttribute} per attribute`);
  }
  if (settings.minAttributes > 0) {
    parts.push(`At least ${settings.minAttributes} attributes`);
  }
  if (settings.pointBudget > 0) {
    parts.push(`${settings.pointBudget}-point budget`);
  }
  if (settings.reserveSeconds > 0) {
    parts.push(`${settings.reserveSeconds}s time bank each`);
  }
  if (settings.turnSeconds > 0) {
    parts.push(`${settings.turnSeconds}s per turn`);
  }
  return parts;
}

export function totalUnits(): number {
  return UNITS.length;
}
