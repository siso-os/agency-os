// A block's built screen on a host: the release ships <block>/dist (bin/screens.mjs: index.html and assets/), and a host
// serves it at /b/<id> with one call. The page asks the host nothing at run time: the host writes what the screen
// should know (ScreenHost) into the page's <script id="block-host">, and sets <html lang> to the language it asks for.
// Optional and additive: a host that never calls mountScreen keeps its own pages (or draws none) as before.
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

/** One place in the host's nav (icon: a name from @siso-blocks/host/web/screen SCREEN_ICONS). */
export type ScreenPlace = { id: string; name: string; href: string; icon?: string };
/** What a host tells a block's screen; every field is optional (the web side reads the same shape). */
export type ScreenHost = {
  hostName?: string;
  signInPath?: string;
  lang?: "vi" | "en";
  user?: { name: string; role?: string } | null;
  nav?: ScreenPlace[];
  home?: string;
};

/** The slot every built screen's page carries, exactly once. */
export const SCREEN_SLOT = '<script type="application/json" id="block-host">null</script>';

/** JSON that is safe inside a <script> element: no "<", ">", "&" or line separators survive as themselves. */
const scriptJson = (value: unknown) =>
  JSON.stringify(value).replace(/[<>&\u2028\u2029]/g, (ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, "0")}`);

/** The built page with the host's facts written in: the slot filled, and <html lang> set when the host asks for one. */
export function screenPage(indexHtml: string, host: ScreenHost): string {
  if (!indexHtml.includes(SCREEN_SLOT)) throw new Error("this page has no block-host slot (is it a built screen?)");
  let html = indexHtml.replace(SCREEN_SLOT, () => `<script type="application/json" id="block-host">${scriptJson(host)}</script>`);
  if (host.lang === "vi" || host.lang === "en") html = html.replace(/<html\b[^>]*>/i, `<html lang="${host.lang}">`);
  return html;
}

/** The release's built screen of a block, or null when the release ships none (an older release, or a block with no screen). */
export function screenDir(releaseRoot: string, id: string): string | null {
  const dir = join(releaseRoot, id, "dist");
  return existsSync(join(dir, "index.html")) ? dir : null;
}

const TYPES: Record<string, string> = {
  js: "text/javascript; charset=utf-8", css: "text/css; charset=utf-8", svg: "image/svg+xml", png: "image/png",
  woff2: "font/woff2", woff: "font/woff", json: "application/json", wasm: "application/wasm",
};

/** The request side mountScreen needs (Hono's context has it). */
type Ctx = { req: { path: string; url: string } };
type App = { get(path: string, handler: (c: Ctx) => Response | Promise<Response>): unknown };

export type MountScreenOptions = {
  /** The block's id: the screen answers at /b/<id> and /b/<id>/*. */
  id: string;
  /** The built screen's folder (screenDir()). */
  dir: string;
  /** The signed-in person's ScreenHost, or null for no session (then a 302 to signInPath?next=<this page>). */
  host(c: Ctx): ScreenHost | null | Promise<ScreenHost | null>;
  /** The host's sign-in page (default /sign-in). */
  signInPath?: string;
  /**
   * Optional (added with one shell): the host's own page around the screen, so the screen sits in the same shell as the
   * host's other pages. Given the built page's head and body (the host's facts already written in), it returns the
   * whole page; the screen then draws no frame of its own (web/screen.tsx: inside the kit's .k-app). Without it the
   * built page is served as it is, with the screen's own frame.
   */
  frame?(c: Ctx, who: ScreenHost, page: ScreenParts): string | Promise<string>;
};

/** The built page split for a host's frame: what goes in its <head> and what goes in its main area. */
export type ScreenParts = { head: string; body: string; lang?: "vi" | "en" };

/** The built page's head and body, for a host's frame. */
export function screenParts(html: string, lang?: "vi" | "en"): ScreenParts {
  const head = /<head\b[^>]*>([\s\S]*?)<\/head>/i.exec(html)?.[1] ?? "";
  const body = /<body\b[^>]*>([\s\S]*?)<\/body>/i.exec(html)?.[1] ?? "";
  // The host's frame brings its own charset, viewport and title.
  const own = head.replace(/<meta (?:charset|name="viewport")[^>]*>\s*/gi, "").replace(/<title>[\s\S]*?<\/title>\s*/i, "");
  return { head: own.trim(), body: body.trim(), ...(lang ? { lang } : {}) };
}

/**
 * Serve a block's built screen at /b/<id> (and /b/<id>/*, the screen reads its own place from the address) and its
 * assets at /b/<id>/assets/<file>. Mount it after the blocks, so a block's own route under /b/<id>/ wins. The page is
 * per person (no-store); the assets are content-hashed (immutable) and hold no person's data.
 */
export function mountScreen(app: App, o: MountScreenOptions): void {
  const id = o.id;
  if (!/^[a-z][a-z0-9-]{0,31}$/.test(id)) throw new Error(`mountScreen: "${id}" is not a block id`);
  const index = readFileSync(join(o.dir, "index.html"), "utf8");
  if (!index.includes(SCREEN_SLOT)) throw new Error(`mountScreen: ${o.dir}/index.html has no block-host slot`);
  const signIn = o.signInPath ?? "/sign-in";
  app.get(`/b/${id}/assets/:file`, (c) => {
    const file = decodeURIComponent(c.req.path.slice(`/b/${id}/assets/`.length));
    const ext = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}\.([a-z0-9]+)$/.exec(file)?.[1];
    const path = join(o.dir, "assets", file);
    if (!ext || !TYPES[ext] || !existsSync(path) || !statSync(path).isFile()) return new Response("not found", { status: 404 });
    return new Response(readFileSync(path), {
      headers: { "content-type": TYPES[ext]!, "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" },
    });
  });
  const page = async (c: Ctx) => {
    const who = await o.host(c);
    if (!who) {
      const u = new URL(c.req.url);
      return new Response(null, { status: 302, headers: { location: `${signIn}?next=${encodeURIComponent(u.pathname + u.search)}`, "cache-control": "no-store" } });
    }
    const filled = screenPage(index, { signInPath: signIn, ...who });
    const html = o.frame ? await o.frame(c, who, screenParts(filled, who.lang)) : filled;
    return new Response(html, {
      headers: {
        "content-type": "text/html; charset=utf-8",
        "cache-control": "no-store",
        "x-content-type-options": "nosniff",
        // Its own frames only (docs' sign-in step opens inside the docs screen's frame).
        "content-security-policy": "frame-ancestors 'self'",
      },
    });
  };
  app.get(`/b/${id}`, page);
  app.get(`/b/${id}/*`, page);
}
