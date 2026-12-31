// The bridge on its own, for a host whose API cannot start T3 itself (an api that runs in Docker
// in a VM, while T3 and the Claude seat run on the machine itself). The same block, from the same settings (the environment), serving
// only the bridge's two paths on one port: Paperclip's http adapter calls /paperclip/bridge/run, and a live run's
// Claude calls /paperclip/bridge/mcp/<handle>. Everything else is 404; it has no sessions and no database.
//   node blocks/paperclip/src/bridge-serve.ts     (Node strips the types; env PAPERCLIP_BRIDGE_LISTEN, default 127.0.0.1:8863)
import { createServer, type Server } from "node:http";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import { existsSync, realpathSync } from "node:fs";
import { Hono } from "hono";
import { BRIDGE_PATH, RELAY_PATH, createPaperclipBlock, type PaperclipBlockOptions } from "./server.ts";
import { paperclipSettings } from "./settings.ts";

/** The bridge's two paths, and nothing else of the block. */
export function bridgeApp(options: PaperclipBlockOptions = {}): Hono {
  const block = new Hono();
  createPaperclipBlock(options).mount(block, { pool: null as never, user: () => null, can: () => false });
  const app = new Hono();
  app.all(BRIDGE_PATH, (c) => block.fetch(c.req.raw));
  app.all(`${RELAY_PATH}/:handle`, (c) => block.fetch(c.req.raw));
  // That it is up and reachable (a bring-up's and a container's probe): nothing about any run.
  app.get(HEALTH_PATH, (c) => c.json({ ok: true }));
  return app;
}

export const HEALTH_PATH = "/paperclip/bridge/health";

/** node:http in front of the app: requests and answers stream through as they are. */
export function serveBridge(app: Hono, host: string, port: number): Server {
  return createServer(async (req, res) => {
    try {
      const headers = new Headers();
      for (const [name, value] of Object.entries(req.headers)) for (const one of [value ?? []].flat()) headers.append(name, one);
      const method = req.method ?? "GET";
      const body = method === "GET" || method === "HEAD" ? undefined : (Readable.toWeb(req) as ReadableStream);
      const answer = await app.fetch(new Request(`http://${host}:${port}${req.url ?? "/"}`, { method, headers, body, duplex: "half" } as RequestInit));
      res.writeHead(answer.status, Object.fromEntries(answer.headers));
      if (answer.body && method !== "HEAD") {
        const body = Readable.fromWeb(answer.body as never);
        // Paperclip can close the connection after reading the headers. The T3 run still settles its task.
        res.once("close", () => body.destroy());
        body.pipe(res);
      } else res.end();
    } catch (e) {
      console.error(JSON.stringify({ event: "paperclip.bridge.serve_error", message: String((e as Error)?.message ?? e).slice(0, 200) }));
      if (!res.headersSent) res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "the bridge failed" }));
    }
  }).listen(port, host);
}

/**
 * Why this bridge must not start, or null. Its runs always name their engine: a T3 project the bridge adds has no
 * default model (T3 0.1.11 refuses a thread there: "the project has no default model"), so the provider instance and
 * model are both required, each named when missing.
 */
export function cannotStart(env: Record<string, string | undefined>): string | null {
  const missing = ["PAPERCLIP_BRIDGE_PROVIDER", "PAPERCLIP_BRIDGE_MODEL"].filter((k) => !env[k]?.trim());
  if (missing.length) return `the bridge names no engine: set ${missing.join(" and ")} (a T3 provider instance and its model; a new T3 project has no default model)`;
  let s;
  try {
    s = paperclipSettings({}, env);
  } catch (e) {
    return String((e as Error)?.message ?? e);
  }
  if (!s?.bridge) return "the bridge is off: set PAPERCLIP_PUBLIC_URL, PAPERCLIP_SYNC_SECRET and PAPERCLIP_BRIDGE_T3 (blocks/paperclip/README.md)";
  return null;
}

if (process.argv[1] && existsSync(process.argv[1]) && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const problem = cannotStart(process.env);
  if (problem) {
    console.error(problem);
    process.exit(1);
  }
  const s = paperclipSettings({}, process.env)!;
  const [host, port] = (process.env.PAPERCLIP_BRIDGE_LISTEN?.trim() || "127.0.0.1:8863").split(/:(?=\d+$)/);
  serveBridge(bridgeApp(), host!, Number(port)).on("listening", () =>
    console.log(JSON.stringify({ event: "paperclip.bridge.listening", at: `${host}:${port}`, asPerson: !!s.bridge?.person })),
  );
}
