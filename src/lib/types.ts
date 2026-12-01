export type Slot = "p1" | "p2";
export type Phase = "lobby" | "bans" | "picks" | "done";
export type TurnKind = "ban" | "pick";
export type FirstPick = "host" | "guest" | "random";
export type BanStage = "initial" | "mid";

export interface BlindBans {
  p1: string[];
  p2: string[];
}

export interface BlindState {
  stage: BanStage;
  /** How many bans each player must lock in. */
  required: number;
  locked: Record<Slot, boolean>;
  counts: Record<Slot, number>;
}

export interface Unit {
  id: string;
  slug: string;
  name: string;
  rarity: number;
  class: string;
  attribute: string;
  faction: string;
  image: string;
}

export interface PlayerInfo {
  slot: Slot;
  name: string;
  host: boolean;
  ready: boolean;
  joinedAt: number;
}

export interface DraftSettings {
  /** total units each player ends up with (including a forced wildcard) */
  rounds: number;
  /** interactive bans per player in the opening ban phase */
  bansPerPlayer: number;
  /** optional second ban phase after the first two pick rounds */
  midBansPerPlayer: number;
  /** both players lock the same ban phase at once, hidden until reveal */
  blindBans: boolean;
  /** a unit picked by one player stays available to the other */
  mirrorPicks: boolean;
  /** host = P1, guest = P2, random = seeded coin flip */
  firstPick: FirstPick;
  /** shared seconds each player can spend when a turn timer expires */
  reserveSeconds: number;
  /** 0 disables the cap */
  maxPerClass: number;
  /** 0 disables the cap */
  maxPerAttribute: number;
  /** 0 disables the rule */
  minAttributes: number;
  /** 0 disables point-buy; 5★ = 2 points, 4★ = 1 point */
  pointBudget: number;
  /** roll one unit at match start and force it onto both teams */
  wildcard: boolean;
  /** randomly banned units before the draft */
  randomUnitBans: number;
  randomClassBans: number;
  randomAttributeBans: number;
  /** 0 disables the turn timer */
  turnSeconds: number;
  pickMode: "choose" | "random";
  /** empty array means "any" */
  classes: string[];
  attributes: string[];
}

export interface Turn {
  kind: TurnKind;
  slot: Slot;
  endsAt: number | null;
  /** Both players act on this turn; used by blind ban phases. */
  simultaneous?: boolean;
  /** Number of bans each player must submit when simultaneous. */
  required?: number;
  stage?: BanStage;
}

export interface LogEntry {
  id: string;
  at: number;
  slot: Slot | null;
  kind:
    | "system"
    | "join"
    | "ready"
    | "start"
    | "ban"
    | "pick"
    | "roll"
    | "timeout"
    | "blind"
    | "reset";
  text: string;
  unitId?: string;
}

export interface RoomState {
  code: string;
  seed: string;
  createdAt: number;
  updatedAt: number;
  phase: Phase;
  players: PlayerInfo[];
  settings: DraftSettings;
  /** unit ids still legal for this match (after class / attribute bans) */
  pool: string[];
  bans: {
    units: string[];
    classes: string[];
    attributes: string[];
  };
  picks: Record<Slot, string[]>;
  /** Resolved at match start from settings.firstPick. */
  firstSlot: Slot;
  /** Remaining reserve seconds per player. */
  timeBanks: Record<Slot, number>;
  /** Forced unit included by both teams, or null. */
  wildcard: string | null;
  /** Public progress for a simultaneous ban phase; choices stay in secrets. */
  blind: BlindState | null;
  turn: Turn | null;
  turnIndex: number;
  rngCursor: number;
  log: LogEntry[];
}

export type Action =
  | { type: "settings"; settings: Partial<DraftSettings> }
  | { type: "ready"; ready: boolean }
  | { type: "start"; settings?: Partial<DraftSettings> }
  | { type: "select"; unitId: string }
  | { type: "randomSelect" }
  | { type: "blindBans"; unitIds: string[] }
  | { type: "timeout" }
  | { type: "reset" }
  | { type: "rename"; name: string };

export interface Secrets {
  p1?: string;
  p2?: string;
  /** Hidden blind-ban selections until both players lock. */
  blind?: BlindBans | null;
}

export interface RoomRecord {
  code: string;
  state: RoomState;
  version: number;
  secrets: Secrets;
}
