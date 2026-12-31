// What the block needs from its documents engine, and the AFFiNE implementation of it. The routes (server.ts) only
// talk to this interface, so the OIDC and permission tests can run without the sidecar, and the e2e suite runs the
// very same tests against the real AFFiNE.
import * as Y from "yjs";
import { AffineAdmin, AffineError } from "./affine.ts";
import { Bridge, emptyRootDoc, renameRootDoc, SyncSession } from "./sync.ts";

type RootPage = { id: string; title: string; createDate: number | null; updatedDate: number | null; trash: boolean };

/** The workspace's doc list as AFFiNE's own sidebar reads it: root doc meta.pages (id, title, dates, trash flag). */
export function rootPages(root: Uint8Array): RootPage[] {
  const doc = new Y.Doc();
  Y.applyUpdate(doc, root);
  const pages = doc.getMap("meta").get("pages");
  if (!(pages instanceof Y.Array)) return [];
  return pages.toArray().flatMap((p) => {
    if (!(p instanceof Y.Map) || typeof p.get("id") !== "string") return [];
    const num = (v: unknown) => (typeof v === "number" ? v : null);
    return [{ id: p.get("id") as string, title: String(p.get("title") ?? ""), createDate: num(p.get("createDate")), updatedDate: num(p.get("updatedDate")), trash: p.get("trash") === true }];
  });
}

export type DocSummary = { id: string; title: string; updatedAt: string | null; createdAt: string | null };
export type DocBody = { id: string; title: string; markdown: string };
export type BackendStatus = { affine: boolean; version: string | null; bridge: boolean };

export interface DocsBackend {
  status(): Promise<BackendStatus>;
  /** First-boot setup, idempotent: admin, config (OIDC client, signup rules), the shared workspace. Returns its id. */
  setup(input: SetupInput): Promise<{ workspaceId: string }>;
  /** Make sure the person has an enabled AFFiNE account and is a member of the shared workspace. */
  provision(workspaceId: string, email: string, name: string): Promise<void>;
  /** Lock a person out: AFFiNE's banUser ends their sessions and memberships. false if AFFiNE never knew them. */
  lock(email: string): Promise<boolean>;
  recent(workspaceId: string, limit: number): Promise<DocSummary[]>;
  read(workspaceId: string, docId: string): Promise<DocBody | null>;
  create(workspaceId: string, docId: string, title: string, markdown: string): Promise<void>;
  /** false: the doc is gone (deleted, or never existed). */
  update(workspaceId: string, docId: string, change: { title?: string; markdown?: string }): Promise<boolean>;
  mintAgentToken(workspaceId: string, name: string, days: number): Promise<{ id: string; token: string; expiresAt: string | null }>;
  revokeAgentToken(workspaceId: string, id: string): Promise<void>;
}

export type SetupInput = {
  workspaceId: string | null;
  workspaceName: string;
  oidc: { clientId: string; clientSecret: string; issuer: string };
};

export class AffineBackend implements DocsBackend {
  readonly admin: AffineAdmin;
  readonly bridge: Bridge;
  /** Writes to one workspace run one after another in this process (AFFiNE locks each doc while it squashes). */
  private queue = new Map<string, Promise<unknown>>();
  private serial<T>(workspaceId: string, work: () => Promise<T>): Promise<T> {
    const next = (this.queue.get(workspaceId) ?? Promise.resolve()).catch(() => {}).then(work);
    this.queue.set(workspaceId, next);
    void next.finally(() => {
      if (this.queue.get(workspaceId) === next) this.queue.delete(workspaceId);
    }).catch(() => {});
    return next;
  }
  constructor(admin: AffineAdmin, bridge: Bridge) {
    this.admin = admin;
    this.bridge = bridge;
  }

  async status(): Promise<BackendStatus> {
    const [info, bridge] = await Promise.all([this.admin.info().catch(() => null), this.bridge.health()]);
    return { affine: !!info, version: info?.compatibility ?? null, bridge };
  }

  async setup(input: SetupInput): Promise<{ workspaceId: string }> {
    await this.admin.ensureAdmin(`${input.workspaceName} Docs`);
    const wanted = [
      // Sign-in is only through the host (OIDC). No password sign-up; an OIDC sign-in may create the account.
      { module: "auth", key: "allowSignup", value: false },
      { module: "auth", key: "allowSignupForOauth", value: true },
      // Only this service account invites (to add people to the shared workspace); the anti-abuse invite quota is
      // for public servers and refuses an unverified service account outright.
      { module: "auth", key: "inviteQuotaShadowMode", value: true },
      // AFFiNE's MCP server (agents' read-only tokens) lives in the copilot plugin; no AI provider is configured.
      { module: "copilot", key: "enabled", value: true },
      {
        module: "oauth",
        key: "providers.oidc",
        value: {
          clientId: input.oidc.clientId,
          clientSecret: input.oidc.clientSecret,
          issuer: input.oidc.issuer,
          // The issuer is the host api on the private compose network.
          allowPrivateNetwork: true,
          args: { scope: "openid profile email" },
        },
      },
    ];
    // Push only what differs: every oauth change makes AFFiNE drop and re-check the provider (a sign-in gap).
    const current = await this.admin.appConfig().catch(() => ({}) as Record<string, Record<string, unknown>>);
    const at = (module: string, key: string) => key.split(".").reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], current[module]);
    const changed = wanted.filter((u) => {
      const now = at(u.module, u.key);
      if (u.value && typeof u.value === "object") return !now || typeof now !== "object" || Object.entries(u.value).some(([k, v]) => JSON.stringify((now as Record<string, unknown>)[k]) !== JSON.stringify(v));
      return JSON.stringify(now) !== JSON.stringify(u.value);
    });
    if (changed.length) {
      await this.admin.setConfig(changed);
      await new Promise((r) => setTimeout(r, 500));
    }
    // AFFiNE checks our discovery document asynchronously; until then "Sign in with OIDC" does not exist.
    for (let i = 0; !(await this.admin.oauthProviders()).includes("OIDC"); i++) {
      if (i >= 40) throw new AffineError("AFFiNE did not accept the OIDC issuer (is it reachable from the AFFiNE container?)", "OIDC_NOT_REGISTERED");
      await new Promise((r) => setTimeout(r, 250));
    }
    let workspaceId = input.workspaceId;
    if (!workspaceId || !(await this.admin.workspaceExists(workspaceId))) workspaceId = await this.admin.createWorkspace();
    const s = await SyncSession.open(this.admin, workspaceId);
    try {
      const root = await s.load(workspaceId);
      if (!root) await s.push(workspaceId, emptyRootDoc(input.workspaceName));
      else await s.push(workspaceId, renameRootDoc(root, input.workspaceName));
    } finally {
      s.close();
    }
    return { workspaceId };
  }

  async provision(workspaceId: string, email: string, name: string): Promise<void> {
    let user = await this.admin.userByEmail(email);
    if (!user) user = await this.admin.createUser(email, name);
    if (user.disabled) user = await this.admin.enableUser(user.id);
    if (!(await this.admin.isMember(workspaceId, user.id))) await this.admin.addMember(workspaceId, email);
  }

  async lock(email: string): Promise<boolean> {
    const user = await this.admin.userByEmail(email);
    if (!user) return false;
    if (!user.disabled) await this.admin.banUser(user.id);
    return true;
  }

  async recent(workspaceId: string, limit: number): Promise<DocSummary[]> {
    // The root doc is the truth for what exists (AFFiNE's page index fills in asynchronously, and keeps trashed docs);
    // the index adds the server's last-update time when it has it.
    const [pages, indexed] = await Promise.all([this.pages(workspaceId), this.admin.recentDocs(workspaceId, 100).catch(() => [])]);
    const touched = new Map(indexed.map((d) => [d.id, d.updatedAt]));
    const iso = (n: number | null) => (n ? new Date(n).toISOString() : null);
    return pages
      .filter((p) => !p.trash)
      .map((p) => {
        const updated = [touched.get(p.id) ?? null, iso(p.updatedDate), iso(p.createDate)].filter(Boolean).sort().at(-1) ?? null;
        return { id: p.id, title: p.title, updatedAt: updated, createdAt: iso(p.createDate) };
      })
      .sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""))
      .slice(0, limit);
  }

  private async pages(workspaceId: string): Promise<RootPage[]> {
    const root = await this.admin.docBinary(workspaceId, workspaceId);
    return root ? rootPages(root) : [];
  }

  private async liveIds(workspaceId: string): Promise<Set<string>> {
    return new Set((await this.pages(workspaceId)).filter((p) => !p.trash).map((p) => p.id));
  }

  async read(workspaceId: string, docId: string): Promise<DocBody | null> {
    if (!(await this.liveIds(workspaceId)).has(docId)) return null;
    const bin = await this.admin.docBinary(workspaceId, docId);
    if (!bin) return null;
    const md = await this.bridge.markdown(Buffer.from(bin).toString("base64"), docId, workspaceId);
    return { id: docId, title: md.title, markdown: md.markdown };
  }

  async create(workspaceId: string, docId: string, title: string, markdown: string): Promise<void> {
    return this.serial(workspaceId, () => this.createNow(workspaceId, docId, title, markdown));
  }

  private async createNow(workspaceId: string, docId: string, title: string, markdown: string): Promise<void> {
    const s = await SyncSession.open(this.admin, workspaceId);
    try {
      const root = await s.load(workspaceId);
      if (!root) throw new AffineError("workspace has no root doc", "NO_ROOT");
      // The doc first, then its entry in the root doc (so the sidebar never lists a doc that is not there yet).
      // A deterministic seed ID can be retried after the doc push succeeded but root registration failed.
      // Never replace existing bytes (they may already include a person's edits).
      if (!(await s.load(docId))) await s.push(docId, (await this.bridge.create(docId, title, markdown)).update);
      if (!rootPages(Buffer.from(root, "base64")).some(p => p.id === docId)) {
        await s.push(workspaceId, (await this.bridge.rootAdd(root, docId, title)).update);
      }
    } finally {
      s.close();
    }
  }

  async update(workspaceId: string, docId: string, change: { title?: string; markdown?: string }): Promise<boolean> {
    return this.serial(workspaceId, () => this.updateNow(workspaceId, docId, change));
  }

  private async updateNow(workspaceId: string, docId: string, change: { title?: string; markdown?: string }): Promise<boolean> {
    if (!(await this.liveIds(workspaceId)).has(docId)) return false;
    const s = await SyncSession.open(this.admin, workspaceId);
    try {
      const doc = await s.load(docId);
      if (!doc) return false;
      if (change.markdown !== undefined) await s.push(docId, (await this.bridge.update(docId, doc, change.markdown)).update);
      if (change.title !== undefined) {
        const root = await s.load(workspaceId);
        const fresh = (await s.load(docId))!;
        const t = await this.bridge.title(fresh, root ?? "", docId, change.title);
        await s.push(docId, t.doc);
        if (root) await s.push(workspaceId, t.root);
      }
      return true;
    } finally {
      s.close();
    }
  }

  async mintAgentToken(workspaceId: string, name: string, days: number) {
    return this.admin.createMcpCredential(workspaceId, name, days);
  }

  async revokeAgentToken(workspaceId: string, id: string): Promise<void> {
    await this.admin.revokeMcpCredential(workspaceId, id);
  }
}
