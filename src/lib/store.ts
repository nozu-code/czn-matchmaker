import { promises as fs } from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { getSupabaseConfig, getSupabaseServerKey } from "./env";
import type { RoomRecord, RoomState, Secrets } from "./types";

export interface RoomStore {
  readonly kind: "supabase" | "file";
  get(code: string): Promise<RoomRecord | null>;
  create(code: string, state: RoomState, secrets: Secrets): Promise<RoomRecord>;
  /** Returns null when `expectedVersion` is stale (someone else wrote first). */
  update(
    code: string,
    expectedVersion: number,
    state: RoomState,
    secrets?: Secrets,
  ): Promise<RoomRecord | null>;
}

export class NotFoundError extends Error {}
export class ConflictError extends Error {}

/* ------------------------------------------------------------------ */
/* local file store — zero setup, one process                          */
/* ------------------------------------------------------------------ */

type FilePayload = { state: RoomState; secrets: Secrets; version: number };

class FileStore implements RoomStore {
  readonly kind = "file" as const;
  private dir: string;
  private locks = new Map<string, Promise<unknown>>();

  constructor(dir: string) {
    this.dir = dir;
  }

  private file(code: string) {
    return path.join(this.dir, `${code}.json`);
  }

  private async read(code: string): Promise<FilePayload | null> {
    try {
      const raw = await fs.readFile(this.file(code), "utf8");
      return JSON.parse(raw) as FilePayload;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw error;
    }
  }

  private async write(code: string, payload: FilePayload): Promise<void> {
    await fs.mkdir(this.dir, { recursive: true });
    await fs.writeFile(
      this.file(code),
      JSON.stringify(payload, null, 2),
      "utf8",
    );
  }

  private withLock<T>(code: string, fn: () => Promise<T>): Promise<T> {
    const previous = this.locks.get(code) ?? Promise.resolve();
    const next = previous.then(fn, fn);
    this.locks.set(
      code,
      next.catch(() => undefined),
    );
    return next;
  }

  async get(code: string): Promise<RoomRecord | null> {
    const payload = await this.read(code);
    if (!payload) return null;
    return { code, ...payload };
  }

  async create(
    code: string,
    state: RoomState,
    secrets: Secrets,
  ): Promise<RoomRecord> {
    return this.withLock(code, async () => {
      if (await this.read(code)) throw new ConflictError("Room exists");
      const payload: FilePayload = { state, secrets, version: 0 };
      await this.write(code, payload);
      return { code, ...payload };
    });
  }

  async update(
    code: string,
    expectedVersion: number,
    state: RoomState,
    secrets?: Secrets,
  ): Promise<RoomRecord | null> {
    return this.withLock(code, async () => {
      const current = await this.read(code);
      if (!current) throw new NotFoundError(code);
      if (current.version !== expectedVersion) return null;
      const payload: FilePayload = {
        state,
        secrets: { ...current.secrets, ...(secrets ?? {}) },
        version: current.version + 1,
      };
      await this.write(code, payload);
      return { code, ...payload };
    });
  }
}

/* ------------------------------------------------------------------ */
/* supabase store — survives deploys, gives you realtime               */
/* ------------------------------------------------------------------ */

class SupabaseStore implements RoomStore {
  readonly kind = "supabase" as const;
  // typed loosely to keep the dependency optional at build time
  private client: any;

  constructor(client: unknown) {
    this.client = client;
  }

  async get(code: string): Promise<RoomRecord | null> {
    const [{ data: row, error }, { data: secret }] = await Promise.all([
      this.client
        .from("rooms")
        .select("code,state,version")
        .eq("code", code)
        .maybeSingle(),
      this.client
        .from("room_secrets")
        .select("*")
        .eq("code", code)
        .maybeSingle(),
    ]);
    if (error) throw new Error(error.message);
    if (!row) return null;
    return {
      code: row.code,
      state: row.state as RoomState,
      version: row.version as number,
      secrets: {
        p1: secret?.p1_token ?? undefined,
        p2: secret?.p2_token ?? undefined,
        blind: secret?.blind ?? undefined,
      },
    };
  }

  async create(
    code: string,
    state: RoomState,
    secrets: Secrets,
  ): Promise<RoomRecord> {
    const { error } = await this.client
      .from("rooms")
      .insert({ code, state, version: 0 });
    if (error) {
      if (error.code === "23505") throw new ConflictError("Room exists");
      throw new Error(error.message);
    }
    const secretRow: Record<string, unknown> = {
      code,
      p1_token: secrets.p1 ?? null,
      p2_token: null,
    };
    if (secrets.blind !== undefined) secretRow.blind = secrets.blind;
    const { error: secretError } = await this.client
      .from("room_secrets")
      .insert(secretRow);
    if (secretError) throw new Error(secretError.message);
    return { code, state, secrets, version: 0 };
  }

  async update(
    code: string,
    expectedVersion: number,
    state: RoomState,
    secrets?: Secrets,
  ): Promise<RoomRecord | null> {
    const { data, error } = await this.client
      .from("rooms")
      .update({ state, version: expectedVersion + 1, updated_at: new Date().toISOString() })
      .eq("code", code)
      .eq("version", expectedVersion)
      .select("code");
    if (error) throw new Error(error.message);
    if (!data || data.length === 0) return null;

    if (secrets) {
      const patch: Record<string, unknown> = {};
      if (secrets.p1) patch.p1_token = secrets.p1;
      if (secrets.p2) patch.p2_token = secrets.p2;
      if (secrets.blind !== undefined) patch.blind = secrets.blind;
      if (Object.keys(patch).length > 0) {
        const { error: secretError } = await this.client
          .from("room_secrets")
          .update(patch)
          .eq("code", code);
        if (secretError) throw new Error(secretError.message);
      }
    }
    return { code, state, secrets: secrets ?? {}, version: expectedVersion + 1 };
  }
}

/* ------------------------------------------------------------------ */

let store: RoomStore | null = null;

export function getStore(): RoomStore {
  if (store) return store;

  const config = getSupabaseConfig();
  const key = getSupabaseServerKey(config);

  if (config.url && key) {
    if (!config.secretKey) {
      console.warn(
        "[czn] No SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY — using the publishable key for writes. " +
          "Apply supabase/schema-publishable.sql or add a secret key to keep room tokens private.",
      );
    }
    store = new SupabaseStore(
      createClient(config.url, key, { auth: { persistSession: false } }),
    );
  } else {
    const dir =
      process.env.ROOM_DATA_DIR ??
      path.join(process.cwd(), ".data", "rooms");
    store = new FileStore(dir);
  }
  return store;
}

export function storeKind(): "supabase" | "file" {
  return getStore().kind;
}
