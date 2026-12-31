// Umami (web analytics, MIT, https://github.com/umami-software/umami) keeps its own accounts and has no OpenID
// Connect. The sso block's gate decides who reaches Umami at all (its door asks /sso/analytics/gate on every request but
// the public tracker); this file gives the person who passed the gate a Umami session of their own, with no Umami
// password to learn, through Umami 3.5's own admin API:
//   1. sign in as Umami's admin (POST /api/auth/login): the break-glass account, never a person's session;
//   2. find the person's account by an id made from their OS id (GET /api/users/<id>), or make it with that id
//      (POST /api/users). A name never finds an account, so two people never share one and a renamed person keeps theirs;
//   3. give it a fresh random password, its name and the role "view-only" (POST /api/users/<id>): nobody is a Umami admin
//      through the door. Umami binds every token to the password's hash (src/app/api/auth/login/route.ts, "a password
//      change invalidates old tokens"), so each start ends the person's earlier Umami sessions;
//   4. set their role in the team that owns the shop's site from their OS roles, on every start, whatever it was changed
//      to inside Umami (POST /api/teams/<team>/users/<id>, or POST /api/teams/<team>/users the first time);
//   5. sign in as the person (POST /api/auth/login) and hand the token to Umami's own /sso page once.
// The gate (server.ts) then lets a request through only while the person's OS roles still give the team role set here,
// and only with the token made here. Nothing here is logged or kept: the token goes to the browser once.
import { createHash, randomBytes } from "node:crypto";

export type UmamiAdmin = {
  /** Umami's own server, as the host reaches it (http://analytics-umami:3000). */
  upstream: string;
  user: string;
  password: string;
  /** The team that owns the shop's site; every person allowed in is put in it with the role their OS roles give. */
  teamId: string;
  /** Host roles whose people manage that team (team-manager); everyone else allowed in views it (team-view-only). */
  managerRoles: string[];
};

/** The person behind the gate: their OS id (what finds their account), the account's name, their OS roles. */
export type UmamiPerson = { osId: string; name: string; roles: string[] };

/** The two team roles the door gives. Umami's team-owner (it can delete the team) and admin stay with the break-glass
 *  account. */
export type UmamiTeamRole = "team-manager" | "team-view-only";

export class UmamiError extends Error {}

type Fetch = typeof fetch;

/** RFC 9562 name-based UUIDs (version 5) under this namespace, made once for the accounts this block makes in Umami. */
const ACCOUNT_NAMESPACE = "358e683b-9741-4e7a-b9ab-5310a6a08cf9";

/** The Umami account id of an OS person: a version 5 UUID of their OS id, so the same person always finds the same
 *  account and no name, address or header can point at someone else's. */
export function umamiUserId(osId: string): string {
  const h = createHash("sha1").update(Buffer.from(ACCOUNT_NAMESPACE.replace(/-/g, ""), "hex")).update(osId, "utf8").digest();
  h[6] = (h[6]! & 0x0f) | 0x50;
  h[8] = (h[8]! & 0x3f) | 0x80;
  const x = h.subarray(0, 16).toString("hex");
  return `${x.slice(0, 8)}-${x.slice(8, 12)}-${x.slice(12, 16)}-${x.slice(16, 20)}-${x.slice(20)}`;
}

/** The team role this person's OS roles give. */
export const umamiTeamRole = (admin: Pick<UmamiAdmin, "managerRoles">, roles: readonly string[]): UmamiTeamRole =>
  roles.some((r) => admin.managerRoles.includes(r)) ? "team-manager" : "team-view-only";

const PLAIN = /^\/(?:[A-Za-z0-9_.~%?=&-][A-Za-z0-9/_.~%?=&-]*)?$/;

/** A plain local path: one "/", then only letters, digits and / _ . ~ % ? = & -, never "//" or "/\", and no control
 *  character or backslash before or after percent-decoding (Umami's /sso page checks only "/", "//" and ":", and a
 *  browser drops a TAB, LF or CR, so "/<TAB>/host" became //host). Anything else is null. The door holds Umami's /sso
 *  page to the same rule. */
export function plainLocalPath(raw: unknown): string | null {
  if (typeof raw !== "string" || raw.length > 500 || !PLAIN.test(raw)) return null;
  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return null;
  }
  // biome-ignore lint/suspicious/noControlCharactersInRegex: refusing control characters is the point
  if (/[\u0000-\u001f\u007f\\]/.test(decoded) || decoded.startsWith("//")) return null;
  return raw;
}

/** Where Umami's /sso page sends the person: `landing` when no address (or "/", Umami's empty personal page) is asked
 *  for or when it is the /sso page itself; the address when it is a plain local path; null for anything else (the
 *  start step answers 400 and redirects nowhere). */
export function umamiNext(raw: unknown, landing: string): string | null {
  if (raw === undefined || raw === null || raw === "" || raw === "/") return landing;
  const path = plainLocalPath(raw);
  if (path === null) return null;
  return path.toLowerCase().startsWith("/sso") ? landing : path;
}

export async function call(fetchFn: Fetch, admin: UmamiAdmin, method: string, path: string, token: string | null, body?: unknown): Promise<{ status: number; data: any }> {
  let r: Response;
  try {
    r = await fetchFn(`${admin.upstream}${path}`, {
      method, redirect: "manual", signal: AbortSignal.timeout(10_000),
      headers: { accept: "application/json", ...(body === undefined ? {} : { "content-type": "application/json" }), ...(token ? { authorization: `Bearer ${token}` } : {}) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
  } catch {
    throw new UmamiError(`Umami did not answer ${method} ${path}`);
  }
  let data: any = null;
  try {
    data = await r.json();
  } catch {
    data = null;
  }
  return { status: r.status, data };
}

export async function login(fetchFn: Fetch, admin: UmamiAdmin, username: string, password: string): Promise<string> {
  const r = await call(fetchFn, admin, "POST", "/api/auth/login", null, { username, password });
  const token = r.status === 200 && typeof r.data?.token === "string" ? r.data.token : "";
  if (!token) throw new UmamiError(`Umami refused the sign-in of ${username === admin.user ? "its admin" : "the person"} (${r.status})`);
  return token;
}

/** Whether the account with this id exists (GET /api/users/<id> answers it, or null). */
async function exists(fetchFn: Fetch, admin: UmamiAdmin, adminToken: string, id: string): Promise<boolean> {
  const r = await call(fetchFn, admin, "GET", `/api/users/${id}`, adminToken);
  if (r.status !== 200) throw new UmamiError(`Umami's user lookup answered ${r.status}`);
  return r.data?.id === id;
}

/** A Umami session for this person, made as described at the top of the file, and the team role it carries. The
 *  caller runs one start per person at a time (two at once would each reset the password the other just set). Throws
 *  UmamiError. */
export async function umamiSession(fetchFn: Fetch, admin: UmamiAdmin, person: UmamiPerson): Promise<{ token: string; teamRole: UmamiTeamRole }> {
  const username = person.name.toLowerCase();
  if (!person.osId || !username || username === admin.user.toLowerCase() || !admin.teamId) throw new UmamiError("no Umami account for this person");
  const id = umamiUserId(person.osId);
  const teamRole = umamiTeamRole(admin, person.roles);
  const password = randomBytes(24).toString("base64url");
  const account = { username, password, role: "view-only" };
  const adminToken = await login(fetchFn, admin, admin.user, admin.password);
  let ready = false;
  if (!(await exists(fetchFn, admin, adminToken, id))) {
    const made = await call(fetchFn, admin, "POST", "/api/users", adminToken, { id, ...account });
    ready = made.status === 200 && made.data?.id === id;
    // 400 "User already exists": another start made this account a moment ago (it is found by id now), or its name is
    // taken by an account that is not this person's (not found: refused, never shared).
    if (!ready && !(made.status === 400 && (await exists(fetchFn, admin, adminToken, id)))) {
      throw new UmamiError(`Umami refused the new account (${made.status})`);
    }
  }
  if (!ready) {
    const set = await call(fetchFn, admin, "POST", `/api/users/${id}`, adminToken, account);
    if (set.status !== 200) throw new UmamiError(`Umami refused the update (${set.status})`);
  }
  const team = `/api/teams/${encodeURIComponent(admin.teamId)}/users`;
  const role = await call(fetchFn, admin, "POST", `${team}/${id}`, adminToken, { role: teamRole });
  if (role.status !== 200) {
    // 400 "The User does not exists on this team.": the first visit.
    const added = await call(fetchFn, admin, "POST", team, adminToken, { userId: id, role: teamRole });
    if (added.status !== 200) throw new UmamiError(`Umami refused the team step (${role.status}, ${added.status})`);
  }
  return { token: await login(fetchFn, admin, username, password), teamRole };
}
