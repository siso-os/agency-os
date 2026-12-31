// AFFiNE's own admin surface, as the block's service account (the server's first admin, owner of the shared workspace).
// Every call is upstream AFFiNE 0.27.4 API, read from its source (packages/backend/server/src): /api/setup/create-
// admin-user (core/selfhost/controller.ts), /api/auth/sign-in (core/auth/controller.ts), GraphQL createUser, banUser,
// enableUser, createWorkspace, inviteMembers, acceptInviteById, updateAppConfig, recentlyUpdatedDocs, MCP credentials.
// No fork, no patch, no direct writes to AFFiNE's tables.

export class AffineError extends Error {
  readonly code: string | undefined;
  constructor(message: string, code?: string) {
    super(message);
    this.name = "AffineError";
    this.code = code;
  }
}

export type AffineUser = { id: string; email: string; name: string; disabled: boolean };
export type AffineDocInfo = { id: string; title: string | null; updatedAt: string | null; createdAt: string | null };

/** Collect name=value pairs from Set-Cookie headers into one Cookie header. */
function cookieHeader(res: Response, prior: string | null): string {
  const jar = new Map<string, string>();
  for (const part of (prior ?? "").split(/;\s*/).filter(Boolean)) {
    const i = part.indexOf("=");
    if (i > 0) jar.set(part.slice(0, i), part.slice(i + 1));
  }
  for (const line of res.headers.getSetCookie()) {
    const pair = line.split(";")[0] ?? "";
    const i = pair.indexOf("=");
    if (i > 0) jar.set(pair.slice(0, i), pair.slice(i + 1));
  }
  return [...jar].map(([k, v]) => `${k}=${v}`).join("; ");
}

export class AffineAdmin {
  private cookie: string | null = null;
  readonly baseUrl: string;
  private readonly email: string;
  private readonly password: string;
  private readonly timeoutMs: number;
  constructor(baseUrl: string, email: string, password: string, timeoutMs = 10_000) {
    this.baseUrl = baseUrl;
    this.email = email;
    this.password = password;
    this.timeoutMs = timeoutMs;
  }

  private async http(path: string, init: RequestInit = {}): Promise<Response> {
    return fetch(new URL(path, this.baseUrl), { ...init, signal: AbortSignal.timeout(this.timeoutMs) });
  }

  /** GET /info: AFFiNE's own health answer ({compatibility, type}). */
  async info(): Promise<{ compatibility: string; message: string; type: string }> {
    const res = await this.http("/info");
    if (!res.ok) throw new AffineError(`info ${res.status}`);
    return (await res.json()) as { compatibility: string; message: string; type: string };
  }

  /** First boot: create the server's first admin (only works while AFFiNE has no users). Idempotent by design. */
  async ensureAdmin(name: string): Promise<"created" | "exists"> {
    const cfg = await this.gqlAnon<{ serverConfig: { initialized: boolean } }>("query { serverConfig { initialized } }");
    if (cfg.serverConfig.initialized) return "exists";
    const res = await this.http("/api/setup/create-admin-user", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: this.email, password: this.password, name }),
    });
    if (!res.ok) throw new AffineError(`create-admin-user ${res.status}: ${(await res.text()).slice(0, 200)}`);
    this.cookie = cookieHeader(res, null);
    return "created";
  }

  async signIn(): Promise<void> {
    const res = await this.http("/api/auth/sign-in", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: this.email, password: this.password }),
    });
    if (!res.ok) throw new AffineError(`sign-in ${res.status}`, "SIGN_IN_FAILED");
    this.cookie = cookieHeader(res, null);
  }

  /** The service account's Cookie header (for the socket.io sync connection). */
  async sessionCookie(): Promise<string> {
    if (!this.cookie) await this.signIn();
    return this.cookie!;
  }

  private async gqlAnon<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
    return this.gqlRaw<T>(query, variables, null);
  }

  private async gqlRaw<T>(query: string, variables: Record<string, unknown>, cookie: string | null): Promise<T> {
    const res = await this.http("/graphql", {
      method: "POST",
      headers: { "content-type": "application/json", ...(cookie ? { cookie } : {}) },
      body: JSON.stringify({ query, variables }),
    });
    const text = await res.text();
    let body: { data?: T; errors?: Array<{ message: string; extensions?: { name?: string; code?: string } }> };
    try {
      body = JSON.parse(text);
    } catch {
      throw new AffineError(`graphql ${res.status}: not JSON`);
    }
    if (body.errors?.length) {
      const e = body.errors[0]!;
      throw new AffineError(e.message, e.extensions?.name ?? e.extensions?.code);
    }
    if (!body.data) throw new AffineError(`graphql ${res.status}: no data`);
    return body.data;
  }

  /** GraphQL as the service account; signs in on first use and once more if the session went stale. */
  async gql<T>(query: string, variables: Record<string, unknown> = {}): Promise<T> {
    if (!this.cookie) await this.signIn();
    try {
      return await this.gqlRaw<T>(query, variables, this.cookie);
    } catch (e) {
      if (e instanceof AffineError && /AUTHENTICATION_REQUIRED|UNAUTHENTICATED|Authentication/i.test(`${e.code} ${e.message}`)) {
        await this.signIn();
        return this.gqlRaw<T>(query, variables, this.cookie);
      }
      throw e;
    }
  }

  /** The sign-in providers AFFiNE offers right now (OIDC appears once it has fetched and checked our discovery). */
  async oauthProviders(): Promise<string[]> {
    return (await this.gqlAnon<{ serverConfig: { oauthProviders: string[] } }>("query { serverConfig { oauthProviders } }")).serverConfig.oauthProviders;
  }

  async me(): Promise<{ id: string; email: string }> {
    return (await this.gql<{ currentUser: { id: string; email: string } }>("query { currentUser { id email } }")).currentUser;
  }

  /** The admin's view of AFFiNE's runtime config: { module: { key: value } } as stored. */
  async appConfig(): Promise<Record<string, Record<string, unknown>>> {
    return (await this.gql<{ appConfig: Record<string, Record<string, unknown>> }>("query { appConfig }")).appConfig;
  }

  async setConfig(updates: Array<{ module: string; key: string; value: unknown }>): Promise<void> {
    await this.gql("mutation($u: [UpdateAppConfigInput!]!) { updateAppConfig(updates: $u) }", { u: updates });
  }

  async userByEmail(email: string): Promise<AffineUser | null> {
    const r = await this.gql<{ userByEmail: AffineUser | null }>(
      "query($email: String!) { userByEmail(email: $email) { id email name disabled } }",
      { email },
    );
    return r.userByEmail;
  }

  async createUser(email: string, name: string): Promise<AffineUser> {
    const r = await this.gql<{ createUser: AffineUser }>(
      "mutation($input: CreateUserInput!) { createUser(input: $input) { id email name disabled } }",
      { input: { email, name } },
    );
    return r.createUser;
  }

  async banUser(id: string): Promise<AffineUser> {
    return (await this.gql<{ banUser: AffineUser }>("mutation($id: String!) { banUser(id: $id) { id email name disabled } }", { id })).banUser;
  }

  async enableUser(id: string): Promise<AffineUser> {
    return (await this.gql<{ enableUser: AffineUser }>("mutation($id: String!) { enableUser(id: $id) { id email name disabled } }", { id })).enableUser;
  }

  async createWorkspace(): Promise<string> {
    return (await this.gql<{ createWorkspace: { id: string } }>("mutation { createWorkspace { id } }")).createWorkspace.id;
  }

  async workspaceExists(id: string): Promise<boolean> {
    try {
      await this.gql("query($id: String!) { workspace(id: $id) { id } }", { id });
      return true;
    } catch (e) {
      if (e instanceof AffineError && /not found|NOT_FOUND|SPACE_NOT_FOUND/i.test(`${e.code} ${e.message}`)) return false;
      throw e;
    }
  }

  /** Is this AFFiNE user an accepted member of the workspace? */
  async isMember(workspaceId: string, userId: string): Promise<boolean> {
    const r = await this.gql<{ workspace: { members: Array<{ id: string; status: string }> } }>(
      "query($id: String!) { workspace(id: $id) { members(take: 1000) { id status } } }",
      { id: workspaceId },
    );
    return r.workspace.members.some((m) => m.id === userId && m.status === "Accepted");
  }

  /** Make an existing AFFiNE user a member: the owner invites by email, then the invite is accepted (AFFiNE's own path). */
  async addMember(workspaceId: string, email: string): Promise<void> {
    let r: { inviteMembers: Array<{ email: string; inviteId: string | null; error: { name?: string; message?: string } | null }> };
    try {
      r = await this.gql("mutation($ws: String!, $emails: [String!]!) { inviteMembers(workspaceId: $ws, emails: $emails) { email inviteId error } }", {
        ws: workspaceId,
        emails: [email],
      });
    } catch (e) {
      if (e instanceof AffineError && e.code === "ALREADY_IN_SPACE") return;
      throw e;
    }
    const one = r.inviteMembers[0];
    if (one?.error) {
      if (/ALREADY_IN_SPACE|already/i.test(`${one.error.name} ${one.error.message}`)) return;
      throw new AffineError(`invite: ${one.error.message ?? one.error.name}`, one.error.name);
    }
    if (!one?.inviteId) throw new AffineError("invite: no invite id");
    // acceptInviteById is @Public upstream: an email invitation is accepted for its invitee, no invitee session needed.
    await this.gqlAnon("mutation($id: String!) { acceptInviteById(inviteId: $id) }", { id: one.inviteId });
  }

  async recentDocs(workspaceId: string, first = 20): Promise<AffineDocInfo[]> {
    const r = await this.gql<{ workspace: { recentlyUpdatedDocs: { edges: Array<{ node: AffineDocInfo }> } } }>(
      "query($id: String!, $p: PaginationInput!) { workspace(id: $id) { recentlyUpdatedDocs(pagination: $p) { edges { node { id title updatedAt createdAt } } } } }",
      { id: workspaceId, p: { first } },
    );
    return r.workspace.recentlyUpdatedDocs.edges.map((e) => e.node);
  }

  /** A read-only MCP credential on the workspace (AFFiNE's own /api/workspaces/<id>/mcp server). Returned once. */
  async createMcpCredential(workspaceId: string, name: string, expirationDays = 90): Promise<{ id: string; token: string; expiresAt: string | null }> {
    const r = await this.gql<{ createMcpCredential: { token: string; credential: { id: string; expiresAt: string | null } } }>(
      "mutation($input: CreateMcpCredentialInput!) { createMcpCredential(input: $input) { token credential { id expiresAt } } }",
      { input: { workspaceId, name, accessMode: "READ_ONLY", expirationDays } },
    );
    return { id: r.createMcpCredential.credential.id, token: r.createMcpCredential.token, expiresAt: r.createMcpCredential.credential.expiresAt };
  }

  async revokeMcpCredential(workspaceId: string, id: string): Promise<boolean> {
    const r = await this.gql<{ revokeMcpCredential: boolean }>(
      "mutation($id: ID!, $ws: String!) { revokeMcpCredential(id: $id, workspaceId: $ws) }",
      { id, ws: workspaceId },
    );
    return r.revokeMcpCredential;
  }

  /** The doc's binary (a Yjs update) through AFFiNE's REST route GET /api/workspaces/:id/docs/:guid, or null. */
  async docBinary(workspaceId: string, docId: string): Promise<Uint8Array | null> {
    const path = `/api/workspaces/${encodeURIComponent(workspaceId)}/docs/${encodeURIComponent(docId)}`;
    let res = await this.http(path, { headers: { cookie: await this.sessionCookie() } });
    if (res.status === 401 || res.status === 403) {
      await this.signIn();
      res = await this.http(path, { headers: { cookie: this.cookie! } });
    }
    // A read can squash pending updates under AFFiNE's per-doc lock; a busy doc answers 500 "Too many concurrent
    // writings". It clears in milliseconds: retry a few times with backoff.
    for (let i = 0; res.status === 500 && i < 5; i++) {
      await new Promise((r) => setTimeout(r, 100 * 2 ** i + Math.random() * 100));
      res = await this.http(path, { headers: { cookie: this.cookie! } });
    }
    if (res.status === 404) return null;
    if (!res.ok) throw new AffineError(`doc ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  }
}
