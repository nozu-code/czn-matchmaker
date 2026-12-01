import {
  ConflictError,
  NotFoundError,
  getStore,
} from "./store";
import {
  RuleError,
  addPlayer,
  applyAction,
  createRoom,
  newCode,
  newToken,
  normalizeState,
  slotFromToken,
} from "./draft";
import type {
  Action,
  DraftSettings,
  RoomRecord,
  RoomState,
  Slot,
} from "./types";

const MAX_RETRIES = 12;

export function publicRoom(record: RoomRecord): {
  state: RoomState;
  version: number;
} {
  return { state: normalizeState(record.state), version: record.version };
}

export async function createRoomRecord(
  name: string,
  settings: Partial<DraftSettings> | undefined,
): Promise<{ record: RoomRecord; token: string }> {
  const store = getStore();
  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    const code = newCode();
    const { state, secrets } = createRoom(code, name, settings);
    try {
      const record = await store.create(code, state, secrets);
      return { record, token: secrets.p1! };
    } catch (error) {
      if (error instanceof ConflictError) continue;
      throw error;
    }
  }
  throw new Error("Could not allocate a room code. Try again.");
}

export async function fetchRoom(code: string): Promise<RoomRecord | null> {
  const record = await getStore().get(normalizeCode(code));
  if (!record) return null;
  return { ...record, state: normalizeState(record.state) };
}

export async function joinRoom(
  code: string,
  name: string,
): Promise<{ record: RoomRecord; token: string; slot: Slot }> {
  const store = getStore();
  const roomCode = normalizeCode(code);

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    const record = await store.get(roomCode);
    if (!record) throw new NotFoundError("Room not found.");
    if (record.secrets.p2) throw new RuleError("This room is already full.");

    const token = newToken();
    const state = addPlayer(normalizeState(record.state), name);
    const updated = await store.update(roomCode, record.version, state, {
      ...record.secrets,
      p2: token,
    });
    if (updated) return { record: updated, token, slot: "p2" };
  }
  throw new ConflictError("The room kept changing. Try again.");
}

export async function performAction(
  code: string,
  token: string | null,
  action: Action,
): Promise<{ record: RoomRecord; slot: Slot | null }> {
  const store = getStore();
  const roomCode = normalizeCode(code);

  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {
    const record = await store.get(roomCode);
    if (!record) throw new NotFoundError("Room not found.");

    const slot = slotFromToken(record.secrets, token);
    const result = applyAction(
      record.state,
      action,
      slot,
      Date.now(),
      record.secrets,
    );
    const updated = await store.update(
      roomCode,
      record.version,
      result.state,
      result.secrets,
    );
    if (updated) return { record: updated, slot };
  }
  throw new ConflictError("The room is busy. Try again.");
}

export function normalizeCode(code: string): string {
  return String(code ?? "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z2-9]/g, "")
    .slice(0, 5);
}
