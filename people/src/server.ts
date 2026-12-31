// The People block: everyone the host knows, base's role map, and who may do what, on one page. It keeps no people of
// its own: the host's users() is the one list, the host's can() (base's map, loaded with accessPolicy()) decides, and a
// lock goes through the host's setActive(), which ends the person's sessions.
//   GET  /b/people                     the page (people, who may do what, you), in the kit's side shell
//   POST /b/people/:id/lock|unlock     the page's Lock and Unlock forms; back to the page
//   GET  /b/people/assets/:name        the kit's style and script, hashed in their URLs
//   GET  /api/b/people                 { data: { people, roles, capabilities, map } }        people.read
//   GET  /api/b/people/me              { data: { the signed-in person, what they may do } }   any signed-in person
//   POST /api/b/people/:id/lock|unlock { data: { id, active } }                             people.manage
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { withBlockDatabase, ACCESS, clientKitFile, kitNav, type BlockHost, type BlockUser, type ServerBlock } from "@siso-blocks/host";
import { renderForbidden, renderPeople, type PageContext, type PeopleView } from "./page.ts";

export const BLOCK_ID = "people";
export const PEOPLE_READ = "people.read";
export const PEOPLE_MANAGE = "people.manage";
const API = "/api/b/people";
const PAGE = "/b/people";

export type PeopleSettings = { kitDir: string; hostName: string; mark: string; signInPath: string; homePath: string };
export type PeopleBlockOptions = Partial<PeopleSettings> & { env?: Record<string, string | undefined> };

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
/** The kit beside this block: ../ui-kit in a release tree, ../../ui/kit in the monorepo. */
function defaultKitDir(): string {
  const candidates = [here("../../ui-kit"), here("../../../ui/kit")];
  return candidates.find((dir) => existsSync(`${dir}/siso.css`)) ?? candidates[0]!;
}

/** The settings in force: options, then the environment, then the defaults. Throws PEOPLE_SETTINGS on a bad value. */
export function peopleSettings(input: Partial<PeopleSettings> = {}, env: Record<string, string | undefined> = process.env): PeopleSettings {
  const text = (name: string) => env[name]?.trim().replace(/^(["'])(.*)\1$/s, "$2").trim() || undefined;
  const hostName = (input.hostName ?? text("PEOPLE_HOST_NAME") ?? "Agency OS").trim();
  const s: PeopleSettings = {
    kitDir: input.kitDir ?? text("PEOPLE_KIT_DIR") ?? defaultKitDir(),
    hostName,
    mark: input.mark ?? text("PEOPLE_MARK") ?? "",
    signInPath: input.signInPath ?? text("PEOPLE_SIGN_IN_PATH") ?? "/sign-in",
    homePath: input.homePath ?? text("PEOPLE_HOME_PATH") ?? "/",
  };
  if (s.hostName.length < 1 || s.hostName.length > 60) throw new Error("PEOPLE_SETTINGS: the host name must be 1 to 60 characters");
  if (!/^[a-z0-9-]*$/.test(s.mark)) throw new Error("PEOPLE_SETTINGS: the mark must be the name of one of the kit's icons");
  for (const [name, path] of [["sign-in path", s.signInPath], ["home path", s.homePath]] as const)
    if (!path.startsWith("/") || path.startsWith("//")) throw new Error(`PEOPLE_SETTINGS: the ${name} must start with one /`);
  return s;
}

export type Person = BlockUser & { active: boolean };
export type PeopleData = {
  /** "host": the host loaded base's role map (host.access). "can": no map offered; each capability asked of can(). */
  map: "host" | "can";
  people: Array<Person & { capabilities: string[] }>;
  roles: Array<{ id: string; name: string; about: string; capabilities: string[]; people: number }>;
  capabilities: Array<{ id: string; block: string; about: string }>;
};

/** Who may do what, from the host alone: its people, its role map (or its can(), one capability at a time). */
export async function readPeople(host: BlockHost, me: BlockUser): Promise<PeopleData> {
  const listed: Person[] = host.users ? await host.users() : [{ ...me, active: true }];
  const access = host.access;
  const caps = Object.entries(access ? access.map.capabilities : ACCESS.capabilities).map(([id, about]) => ({ id, block: id.slice(0, id.indexOf(".")), about }));
  const asRole = (role: string): BlockUser => ({ id: "", username: "", name: "", roles: [role] });
  const roleIds = access ? Object.keys(access.map.roles) : [...new Set(listed.flatMap((p) => p.roles))];
  for (const p of listed) for (const r of p.roles) if (!roleIds.includes(r)) roleIds.push(r);
  const grants = (role: string) => (access ? access.grants(role) : caps.filter((c) => host.can(asRole(role), c.id)).map((c) => c.id));
  const roles = roleIds.map((id) => {
    const r = access?.map.roles[id];
    return { id, name: r?.name ?? id, about: r?.about ?? (access ? "Not in the role map: holds nothing" : ""), capabilities: grants(id), people: listed.filter((p) => p.active && p.roles.includes(id)).length };
  });
  const held = (p: Person) => caps.map((c) => c.id).filter((c) => p.roles.some((r) => grants(r).includes(c)));
  const people = [...listed]
    .sort((a, b) => Number(b.active) - Number(a.active) || (a.name || a.username).localeCompare(b.name || b.username))
    .map((p) => ({ id: p.id, username: p.username, name: p.name, roles: p.roles, active: p.active, capabilities: held(p) }));
  return { map: access ? "host" : "can", people, roles, capabilities: caps };
}

type C = {
  req: { param(name: string): string | undefined; url: string };
  json(body: unknown, status?: number): Response;
  body(data: string | null, status?: number, headers?: Record<string, string>): Response;
  html(html: string, status?: number): Response;
  header(name: string, value: string): void;
  redirect(location: string, status?: number): Response;
};

/** The kit's files under a name that is nobody's brand: a client reads these addresses in the source of its own page. */
const ASSETS: Record<string, { type: string; file: string }> = {
  "kit.css": { type: "text/css; charset=utf-8", file: "siso.css" },
  "kit.js": { type: "text/javascript; charset=utf-8", file: "siso.js" },
};

export type PeopleBlock = ServerBlock & { pages: string[]; settings: PeopleSettings | null };

export function createPeopleBlock(options: PeopleBlockOptions = {}): PeopleBlock {
  const block: PeopleBlock = {
    id: BLOCK_ID,
    migrationsDir: null,
    pages: [PAGE],
    settings: null,
    // biome-ignore lint: the host's Hono app type
    mount(app: any, host: BlockHost) {
      const { env, ...input } = options;
      const settings = peopleSettings(input, env ?? process.env);
      block.settings = settings;

      const files = new Map<string, { body: string; hash: string }>();
      const asset = (name: string) => {
        if (!files.has(name)) {
          try {
            const body = clientKitFile(readFileSync(`${settings.kitDir}/${ASSETS[name]!.file}`, "utf8"), settings.mark);
            files.set(name, { body, hash: createHash("sha256").update(body).digest("hex").slice(0, 10) });
          } catch {
            return null;
          }
        }
        return files.get(name)!;
      };
      const ctxOf = (user: BlockUser): PageContext => ({
        hostName: settings.hostName,
        mark: settings.mark,
        homePath: settings.homePath,
        user: { id: user.id, name: user.name || user.username },
        links: { page: PAGE, asset: (name) => `${PAGE}/assets/${name}?v=${asset(name)?.hash ?? "missing"}`, lock: (id, active) => `${PAGE}/${encodeURIComponent(id)}/${active ? "unlock" : "lock"}` },
        ...(host.places ? { nav: kitNav({ hostName: settings.hostName, home: settings.homePath, places: host.places(user), current: "people" }) } : {}),
      });
      const fail = (c: C, status: number, code: string, message: string) => c.json({ error: { code, message }, detail: message }, status);

      /** Lock or unlock one person through the host; the same rules for the page's form and the JSON route. */
      const change = async (user: BlockUser, id: string, active: boolean): Promise<{ status: number; code: string; message: string } | null> => {
        if (!host.setActive || !host.users) return { status: 501, code: "NOT_HERE", message: "This host keeps its people elsewhere: lock them there" };
        if (!active && id === user.id) return { status: 409, code: "SELF", message: "You cannot lock yourself out" };
        const known = (await host.users()).find((p) => p.id === id);
        if (!known) return { status: 404, code: "NOT_FOUND", message: "No such person here" };
        if (!(await host.setActive(id, active))) return { status: 404, code: "NOT_FOUND", message: "No such person here" };
        await host.audit?.(user, active ? "people.unlock" : "people.lock", { id, username: known.username });
        return null;
      };

      app.get(PAGE, async (c: C) => {
        const user = host.user(c);
        const url = new URL(c.req.url);
        if (!user) return c.redirect(`${settings.signInPath}?next=${encodeURIComponent(url.pathname + url.search)}`, 302);
        c.header("cache-control", "no-store");
        c.header("content-security-policy", "frame-ancestors 'none'");
        c.header("x-frame-options", "DENY");
        if (!host.can(user, PEOPLE_READ)) return c.html(renderForbidden(ctxOf(user)), 403);
        const data = await readPeople(host, user);
        const view: PeopleView = { ...data, me: data.people.find((p) => p.id === user.id) ?? { ...user, active: true, capabilities: [] }, manage: Boolean(host.setActive && host.users) && host.can(user, PEOPLE_MANAGE), keptElsewhere: !host.setActive || !host.users, note: url.searchParams.get("note") };
        return c.html(renderPeople(view, ctxOf(user)));
      });
      for (const [verb, active] of [["lock", false], ["unlock", true]] as const) {
        app.post(`${PAGE}/:id/${verb}`, async (c: C) => {
          const user = host.user(c);
          if (!user) return c.redirect(`${settings.signInPath}?next=${encodeURIComponent(PAGE)}`, 303);
          if (!host.can(user, PEOPLE_MANAGE)) return c.html(renderForbidden(ctxOf(user)), 403);
          const bad = await change(user, c.req.param("id") ?? "", active);
          return c.redirect(`${PAGE}?note=${bad ? bad.code.toLowerCase() : verb === "lock" ? "locked" : "unlocked"}`, 303);
        });
        app.post(`${API}/:id/${verb}`, async (c: C) => {
          c.header("cache-control", "no-store");
          const user = host.user(c);
          if (!user) return fail(c, 401, "UNAUTHENTICATED", "Not signed in");
          if (!host.can(user, PEOPLE_MANAGE)) return fail(c, 403, "FORBIDDEN", "You may not lock or unlock people here");
          const id = c.req.param("id") ?? "";
          const bad = await change(user, id, active);
          return bad ? fail(c, bad.status, bad.code, bad.message) : c.json({ data: { id, active } });
        });
      }
      app.get(`${PAGE}/assets/:name`, (c: C) => {
        const name = c.req.param("name") ?? "";
        const file = ASSETS[name] ? asset(name) : null;
        if (!file) return c.body("not found", 404, { "content-type": "text/plain; charset=utf-8" });
        return c.body(file.body, 200, { "content-type": ASSETS[name]!.type, "cache-control": "public, max-age=3600", "x-content-type-options": "nosniff" });
      });

      app.get(API, async (c: C) => {
        c.header("cache-control", "no-store");
        const user = host.user(c);
        if (!user) return fail(c, 401, "UNAUTHENTICATED", "Not signed in");
        if (!host.can(user, PEOPLE_READ)) return fail(c, 403, "FORBIDDEN", "You may not see the people here");
        return c.json({ data: await readPeople(host, user) });
      });
      app.get(`${API}/me`, async (c: C) => {
        c.header("cache-control", "no-store");
        const user = host.user(c);
        if (!user) return fail(c, 401, "UNAUTHENTICATED", "Not signed in");
        const caps = Object.keys(host.access ? host.access.map.capabilities : ACCESS.capabilities);
        const capabilities = host.access ? host.access.capabilitiesOf(user) : caps.filter((cap) => host.can(user, cap));
        return c.json({ data: { id: user.id, username: user.username, name: user.name, roles: user.roles, capabilities } });
      });
    },
  };
  return withBlockDatabase(block);
}

export const peopleBlock = createPeopleBlock();
