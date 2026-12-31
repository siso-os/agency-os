// Writes to AFFiNE the way its own editor does: socket.io sync (space:join, space:load-doc, space:push-doc-update,
// packages/backend/server/src/core/sync/gateway.ts) as the block's service account. Doc bytes come from the bridge
// (bridge/bridge.mjs: AFFiNE's native markdown <-> doc functions), so nothing here hand-builds BlockSuite structures
// except the empty workspace root doc (meta.name + meta.pages), which a GraphQL-created workspace does not have yet.
import { io, type Socket } from "socket.io-client";
import * as Y from "yjs";
import { AffineError, type AffineAdmin } from "./affine.ts";

/** The client version we announce on join: the server's own (0.27.4 speaks the sync-026 protocol). */
export const SYNC_CLIENT_VERSION = "0.27.4";

type Ack<T> = { data?: T; error?: { name?: string; message?: string } };

export class Bridge {
  readonly url: string;
  constructor(url: string) {
    this.url = url;
  }
  private async post<T>(path: string, body: Record<string, unknown>): Promise<T> {
    const res = await fetch(new URL(path, this.url), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json()) as T & { error?: string; message?: string };
    if (!res.ok) throw new AffineError(`bridge ${path}: ${json.message ?? json.error ?? res.status}`, "BRIDGE");
    return json;
  }
  async health(): Promise<boolean> {
    try {
      return (await fetch(new URL("/health", this.url), { signal: AbortSignal.timeout(3_000) })).ok;
    } catch {
      return false;
    }
  }
  create(docId: string, title: string, markdown: string) {
    return this.post<{ update: string }>("/create", { docId, title, markdown });
  }
  update(docId: string, doc: string, markdown: string) {
    return this.post<{ update: string }>("/update", { docId, doc, markdown });
  }
  rootAdd(root: string, docId: string, title: string) {
    return this.post<{ update: string }>("/root-add", { root, docId, title });
  }
  title(doc: string, root: string, docId: string, title: string) {
    return this.post<{ doc: string; root: string }>("/title", { doc, root, docId, title });
  }
  markdown(doc: string, docId: string, workspaceId: string) {
    return this.post<{ title: string; markdown: string; unknownBlocks: string[] }>("/markdown", { doc, docId, workspaceId });
  }
}

/** One socket.io session joined to one workspace. Open, do the work, close. */
export class SyncSession {
  private readonly socket: Socket;
  readonly workspaceId: string;
  private constructor(socket: Socket, workspaceId: string) {
    this.socket = socket;
    this.workspaceId = workspaceId;
  }

  static async open(admin: AffineAdmin, workspaceId: string, timeoutMs = 10_000): Promise<SyncSession> {
    const cookie = await admin.sessionCookie();
    const socket = io(admin.baseUrl, {
      path: "/socket.io",
      transports: ["websocket"],
      extraHeaders: { cookie },
      reconnection: false,
      timeout: timeoutMs,
    });
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => reject(new AffineError("sync connect timeout", "SYNC_TIMEOUT")), timeoutMs);
      socket.once("connect", () => (clearTimeout(t), resolve()));
      socket.once("connect_error", (e) => (clearTimeout(t), reject(new AffineError(`sync connect: ${e.message}`, "SYNC_CONNECT"))));
    });
    const s = new SyncSession(socket, workspaceId);
    try {
      const joined = await s.ack<{ success: boolean }>("space:join", { spaceType: "workspace", spaceId: workspaceId, clientVersion: SYNC_CLIENT_VERSION });
      if (!joined.success) throw new AffineError("sync join refused", "SYNC_JOIN");
    } catch (e) {
      socket.close();
      throw e;
    }
    return s;
  }

  private async ack<T>(event: string, payload: Record<string, unknown>): Promise<T> {
    const r = (await this.socket.timeout(15_000).emitWithAck(event, payload)) as Ack<T>;
    if (r?.error) throw new AffineError(`${event}: ${r.error.message ?? r.error.name}`, r.error.name);
    if (r?.data === undefined) throw new AffineError(`${event}: empty answer`);
    return r.data;
  }

  /** The doc's full state as one base64 update, or null if AFFiNE has no such doc. */
  async load(docId: string): Promise<string | null> {
    try {
      const r = await this.ack<{ missing: string; state: string; timestamp: number }>("space:load-doc", {
        spaceType: "workspace",
        spaceId: this.workspaceId,
        docId,
      });
      return r.missing || null;
    } catch (e) {
      if (e instanceof AffineError && /DOC_NOT_FOUND|not found/i.test(`${e.code} ${e.message}`)) return null;
      throw e;
    }
  }

  async push(docId: string, update: string): Promise<number | undefined> {
    const r = await this.ack<{ accepted: boolean; timestamp?: number }>("space:push-doc-update", {
      spaceType: "workspace",
      spaceId: this.workspaceId,
      docId,
      update,
    });
    return r.timestamp;
  }

  close(): void {
    this.socket.close();
  }
}

/** The workspace root doc for a new shared workspace: meta.name and an empty meta.pages (AFFiNE's root doc shape). */
export function emptyRootDoc(name: string): string {
  const doc = new Y.Doc();
  const meta = doc.getMap("meta");
  doc.transact(() => {
    meta.set("name", name);
    meta.set("avatar", "");
    meta.set("pages", new Y.Array());
  });
  return Buffer.from(Y.encodeStateAsUpdate(doc)).toString("base64");
}

/** Rename the workspace (root doc meta.name) as a delta against the current root. */
export function renameRootDoc(currentRoot: string, name: string): string {
  const doc = new Y.Doc();
  Y.applyUpdate(doc, Buffer.from(currentRoot, "base64"));
  const before = Y.encodeStateVector(doc);
  doc.getMap("meta").set("name", name);
  return Buffer.from(Y.encodeStateAsUpdate(doc, before)).toString("base64");
}
