import { IdempotencyKeyStore } from "../../../bos/src/ops/guards.ts";
import { hostFrameAncestor, safeWorkspacePath } from "../../../docs/src/workspace-path.ts";
import { decimalMoney, parseAmount } from "../../src/money.ts";
import { createOidcProvider } from "../../src/oidc.ts";

export type Release = "A" | "B";
export const tenant = "tenant-synthetic-a";
export const origin = "https://tenant-synthetic-a.invalid";
export const callback = origin + "/callback";
type Session = { person: string; tenant: string; scope: string; callback: string };
type Money = { currency?: string | null; minor: number };
type Room = { person: string; roles: string[] | null };

// The serialized records, initialization marker and accepted commands outlive a reader.
export function workspace() {
  return {
    templates: new Map<string, string>(), initialized: false, keys: new IdempotencyKeyStore(),
    sessions: new Map<string, string>(), accepted: new Map<string, string>(), effects: [] as string[],
  };
}

export function reader(release: Release, state: ReturnType<typeof workspace>) {
  const { keys } = state;
  const provider = createOidcProvider("sso");
  // Exercise the host's authorize checks without a database. Only accepted requests
  // reach this port. Sessions below model records after approval by the host.
  const requests: string[] = [];
  const pool = {
    async query(sql: string, params: unknown[]) {
      if (sql.startsWith("INSERT INTO sso.oidc_requests")) requests.push(String(params[3]));
      return { rows: [] };
    },
  } as unknown as Parameters<typeof provider.startAuthorize>[0];

  return {
    requests,
    personalRoom(room: Room, who: string) {
      if (!who || !Array.isArray(room.roles) || room.roles.length !== 0 || room.person !== who)
        throw new Error("private room refused");
      return room.person;
    },
    money(rows: Money[], code: string) {
      if (!rows.length || (code !== "USD" && code !== "VND") || rows.some(row => row.currency !== code))
        throw new Error("ambiguous or relabelled currency");
      return rows.map(({ minor }) => {
        if (!Number.isSafeInteger(minor)) throw new Error("invalid minor units");
        const decimal = decimalMoney(minor, code);
        if (parseAmount(decimal, code) !== BigInt(minor)) throw new Error("lossy money");
        return { currency: code, minor, decimal };
      });
    },
    initialize() {
      if (state.initialized || state.templates.size) throw new Error("already initialized");
      state.templates.set("sop-01", "Open");
      state.templates.set("sop-02", "Close");
      state.initialized = true;
    },
    authorize(query: Record<string, string | undefined>) {
      if (query.scope !== "openid") throw new Error("widened scope");
      return provider.startAuthorize(pool, {
        clientId: tenant, app: "docs", clientSecret: "", requirePkce: true, redirectUris: [callback],
      }, query);
    },
    saveSession(id: string, person: string) {
      const session: Session = { person, tenant, scope: "openid", callback };
      // A stored a flat record. B adds a schema tag and groups the claims.
      state.sessions.set(id, JSON.stringify(release === "A" ? session : { version: 2, claims: session }));
    },
    readSession(id: string) {
      const raw = JSON.parse(state.sessions.get(id) ?? "null");
      const session = raw?.version === undefined ? raw : release === "B" && raw.version === 2 ? raw.claims : null;
      if (!session || typeof session.person !== "string" || !session.person || session.tenant !== tenant ||
          session.scope !== "openid" || session.callback !== callback) throw new Error("session refused");
      return session.person as string;
    },
    localFile(path: string, frame: string) {
      if (hostFrameAncestor(frame) !== origin || !safeWorkspacePath(path, tenant))
        throw new Error("file or frame refused");
      return path;
    },
    async submit(action: string) {
      const key = keys.keyFor(action);
      // Yield between key allocation and the host write to admit a second click.
      await Promise.resolve();
      const prior = state.accepted.get(key);
      if (prior !== undefined && prior !== action) throw new Error("conflicting action");
      if (prior === undefined) {
        state.accepted.set(key, action);
        state.effects.push(action);
      }
      keys.ack(action);
      return key;
    },
  };
}
