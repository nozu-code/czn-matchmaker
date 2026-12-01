export type Slot = "p1" | "p2";
export type Phase = "lobby" | "bans" | "picks" | "done";
export type TurnKind = "ban" | "pick";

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
  /** units each player picks / receives */
  rounds: number;
  /** interactive bans per player */
  bansPerPlayer: number;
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
  | { type: "timeout" }
  | { type: "reset" }
  | { type: "rename"; name: string };

export interface Secrets {
  p1?: string;
  p2?: string;
}

export interface RoomRecord {
  code: string;
  state: RoomState;
  version: number;
  secrets: Secrets;
}
