// A small client for Paperclip's own HTTP API (paperclipai/paperclip, the untouched image). Every call names who it
// acts as: a Better Auth session cookie (a person, or the sync's own account), a board key (pcp_board_…) or an agent
// key. The Origin header is always Paperclip's public URL, which its auth and board-mutation guard accept.
import { createHmac } from "node:crypto";

export type Fetch = (url: string, init: RequestInit) => Promise<Response>;
export type As = { cookie: string } | { bearer: string } | null;
export type Answer = { status: number; data: any; cookies: string[]; retryAfterS?: number };
export type Wait = (ms: number) => Promise<void>;

export class PaperclipError extends Error {
  // Plain fields, not parameter properties: the box runs this file with Node's type stripping (erasableSyntaxOnly).
  readonly status: number;
  readonly what: string;
  readonly data: unknown;
  constructor(status: number, what: string, data: unknown) {
    super(`${what}: Paperclip answered ${status}${message(data)}`);
    this.status = status;
    this.what = what;
    this.data = data;
  }
}

function message(data: unknown): string {
  if (!data) return "";
  if (typeof data === "string") return ` (${data.slice(0, 160)})`;
  const d = data as { error?: unknown; message?: unknown; code?: unknown };
  const m = typeof d.error === "string" ? d.error : typeof d.message === "string" ? d.message : typeof d.code === "string" ? d.code : "";
  return m ? ` (${m.slice(0, 160)})` : "";
}

/** The password of an account the sync makes: derived from the sync secret and the username, never stored. */
export function passwordFor(secret: string, username: string): string {
  return "pc-" + createHmac("sha256", secret).update(`paperclip-account:${username}`).digest("base64url").slice(0, 40);
}

/** "a=1; Path=/; HttpOnly" lines → "a=1; b=2", the Cookie header a later call sends. */
export function cookieHeader(setCookies: string[]): string {
  return setCookies.map((c) => c.split(";")[0]!.trim()).filter((c) => c.includes("=") && !/=$/.test(c)).join("; ");
}

export class Paperclip {
  readonly url: string;
  readonly origin: string;
  private readonly fetchImpl: Fetch;
  private readonly wait: Wait;
  constructor(url: string, origin: string, fetchImpl: Fetch = (u, i) => fetch(u, i), wait: Wait = (ms) => new Promise((done) => setTimeout(done, ms))) {
    this.url = url;
    this.origin = origin;
    this.fetchImpl = fetchImpl;
    this.wait = wait;
  }

  async call(method: string, path: string, opts: { as?: As; body?: unknown; runId?: string } = {}): Promise<Answer> {
    const headers: Record<string, string> = { accept: "application/json", origin: this.origin };
    if (opts.body !== undefined) headers["content-type"] = "application/json";
    if (opts.as && "cookie" in opts.as) headers.cookie = opts.as.cookie;
    if (opts.as && "bearer" in opts.as) headers.authorization = `Bearer ${opts.as.bearer}`;
    if (opts.runId) headers["x-paperclip-run-id"] = opts.runId;
    const res = await this.fetchImpl(this.url + path, {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      redirect: "manual",
      signal: AbortSignal.timeout(30_000),
    });
    const text = await res.text();
    let data: any = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    const after = Number(res.headers.get("x-retry-after") ?? res.headers.get("retry-after") ?? NaN);
    return { status: res.status, data, cookies: res.headers.getSetCookie?.() ?? [], ...(Number.isFinite(after) ? { retryAfterS: after } : {}) };
  }

  /** The call, or a PaperclipError when the status is not one of `ok`. */
  async must(what: string, method: string, path: string, opts: { as?: As; body?: unknown; runId?: string; ok?: number[] } = {}): Promise<any> {
    const r = await this.call(method, path, opts);
    if (!(opts.ok ?? [200, 201]).includes(r.status)) throw new PaperclipError(r.status, what, r.data);
    return r.data;
  }

  /**
   * One sign-in by email and password, Paperclip's answer as it is. Paperclip's sign-in takes a few tries per address in
   * a short window (Better Auth's rate limit, 429): this waits as long as the answer says (at most 30 s, twice) and tries
   * again, then throws a 429. A 429 is never read as "no such account".
   */
  async signIn(email: string, password: string): Promise<Answer> {
    for (let tries = 1; ; tries++) {
      const a = await this.call("POST", "/api/auth/sign-in/email", { body: { email, password } });
      if (a.status !== 429) return a;
      if (tries > 2) throw new PaperclipError(429, `sign in ${email}`, a.data);
      await this.wait(Math.min(Math.max(a.retryAfterS ?? 10, 1), 30) * 1000);
    }
  }

  /** Signs in (signIn); signs up first when there is no such account. Returns the session cookie and user id. */
  async session(email: string, password: string, name: string): Promise<{ cookie: string; userId: string; made: boolean }> {
    const signIn = () => this.signIn(email, password);
    let r = await signIn();
    let made = false;
    if (r.status !== 200) {
      const up = await this.call("POST", "/api/auth/sign-up/email", { body: { email, password, name } });
      if (up.status !== 200) throw new PaperclipError(up.status, `sign up ${email}`, up.data);
      made = true;
      r = up.cookies.length ? up : await signIn();
      if (r.status !== 200) throw new PaperclipError(r.status, `sign in ${email}`, r.data);
    }
    const cookie = cookieHeader(r.cookies);
    const userId = r.data?.user?.id;
    if (!cookie || typeof userId !== "string") throw new PaperclipError(r.status, `sign in ${email}`, "no session cookie or user id");
    return { cookie, userId, made };
  }

  /** The agent a key belongs to (GET /api/agents/me, with its metadata), or null when Paperclip does not take the key. */
  async agentOf(key: string): Promise<{ id: string; companyId: string; name?: string; metadata: unknown } | null> {
    const r = await this.call("GET", "/api/agents/me", { as: { bearer: key } });
    if (r.status !== 200 || typeof r.data?.id !== "string" || typeof r.data?.companyId !== "string") return null;
    return { id: r.data.id, companyId: r.data.companyId, name: r.data.name, metadata: r.data.metadata ?? null };
  }
}

/** A list answer in any of Paperclip's shapes: an array, or { <key>: [...] }, { items }, { data }. */
export function listOf(data: any, key: string): any[] {
  if (Array.isArray(data)) return data;
  for (const k of [key, "items", "data", "rows"]) if (Array.isArray(data?.[k])) return data[k];
  return [];
}

/** The plaintext of a key Paperclip just made, under whichever name it uses. */
export function tokenOf(data: any): string {
  for (const k of ["token", "key", "apiKey", "plaintext", "secret"]) {
    if (typeof data?.[k] === "string" && data[k]) return data[k];
    if (typeof data?.key?.[k] === "string" && data.key[k]) return data.key[k];
  }
  throw new PaperclipError(201, "make a key", "the answer holds no key");
}
