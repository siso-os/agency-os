// The bridge on its own (src/bridge-serve.ts), as the Mini runs it beside T3: plain Node loads the file, it stays off
// without its settings or its engine (provider and model, both named), and on a real port it serves the bridge's two
// paths and nothing else of the block.
import { spawnSync } from "node:child_process";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { T3Runner } from "../src/bridge.ts";
import { bridgeApp, cannotStart, serveBridge } from "../src/bridge-serve.ts";

const ENV = { PAPERCLIP_PUBLIC_URL: "https://pc.test", PAPERCLIP_SYNC_SECRET: "s".repeat(40), PAPERCLIP_URL: "http://paperclip.test:3100", PAPERCLIP_BRIDGE_T3: "/bin/t3", PAPERCLIP_BRIDGE_PROJECT: "/box/bridge" };
const paperclip = async () => new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { "content-type": "application/json" } });
const server = serveBridge(bridgeApp({ env: ENV, fetch: paperclip, log: () => {} }), "127.0.0.1", 0);
afterAll(() => new Promise<void>((done) => server.close(() => done())));
const at = async (path: string, init: RequestInit = {}) => {
  if (!server.listening) await new Promise((r) => server.once("listening", r));
  return fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`, init);
};

describe("the bridge on its own", () => {
  const ENGINE = { PAPERCLIP_BRIDGE_PROVIDER: "claudeWork", PAPERCLIP_BRIDGE_MODEL: "claude-sonnet-5-5" };

  it("plain Node runs the file, and without its settings it says so and stops", () => {
    const run = (env: Record<string, string>) => spawnSync(process.execPath, [join(import.meta.dirname, "..", "src", "bridge-serve.ts")], { env: { PATH: process.env.PATH ?? "", ...env }, encoding: "utf8", timeout: 20_000 });
    const bare = run({});
    expect([bare.status, bare.stderr]).toEqual([1, expect.stringContaining("the bridge names no engine: set PAPERCLIP_BRIDGE_PROVIDER and PAPERCLIP_BRIDGE_MODEL")]);
    const off = run(ENGINE);
    expect([off.status, off.stderr]).toEqual([1, expect.stringContaining("the bridge is off")]);
  });

  it("refuses to start without its engine, naming which is missing: a new T3 project has no default model", () => {
    expect(cannotStart(ENV)).toMatch(/^the bridge names no engine: set PAPERCLIP_BRIDGE_PROVIDER and PAPERCLIP_BRIDGE_MODEL /);
    expect(cannotStart({ ...ENV, PAPERCLIP_BRIDGE_PROVIDER: "claudeWork" })).toMatch(/^the bridge names no engine: set PAPERCLIP_BRIDGE_MODEL \(/);
    expect(cannotStart({ ...ENV, PAPERCLIP_BRIDGE_MODEL: "claude-sonnet-5-5", PAPERCLIP_BRIDGE_PROVIDER: " " })).toMatch(/^the bridge names no engine: set PAPERCLIP_BRIDGE_PROVIDER \(/);
    expect(cannotStart({ ...ENV, ...ENGINE })).toBeNull();
    expect(cannotStart({ ...ENGINE, PAPERCLIP_PUBLIC_URL: "https://pc.test" })).toMatch(/^the bridge is off/);
  });

  it("serves the bridge: Paperclip's POST reaches it with its body, its HEAD check gets 405", async () => {
    const run = await at("/paperclip/bridge/run", { method: "POST", headers: { authorization: "Bearer nope", "content-type": "application/json" }, body: JSON.stringify({ agentId: "a", runId: "r" }) });
    // Always 200 for Paperclip's http adapter, the outcome in the body (server.ts: a non-2xx strands the run's accounting).
    expect([run.status, await run.json()]).toEqual([200, { error: "Paperclip does not know this key", code: 401 }]);
    expect((await at("/paperclip/bridge/run", { method: "HEAD" })).status).toBe(405);
    expect((await at("/paperclip/bridge/mcp/made-up", { method: "POST", body: "{}" })).status).toBe(404);
  });

  it("answers its health path, for a bring-up and a container to see it is there", async () => {
    const res = await at("/paperclip/bridge/health");
    expect([res.status, await res.json()]).toEqual([200, { ok: true }]);
  });

  it.each(["read", "disconnect"])("sends a 2xx before Paperclip's 30-second headers deadline while T3 is still running (%s)", async (client) => {
    let start!: () => void;
    const started = new Promise<void>((resolve) => { start = resolve; });
    let finish!: (outcome: Awaited<ReturnType<T3Runner>>) => void;
    const finished = new Promise<Awaited<ReturnType<T3Runner>>>((resolve) => { finish = resolve; });
    let closeTask!: () => void;
    const closed = new Promise<void>((resolve) => { closeTask = resolve; });
    const calls: string[] = [];
    const bridge = serveBridge(bridgeApp({
      env: ENV, log: () => {},
      fetch: async (url, init) => {
        const path = new URL(url).pathname;
        calls.push(`${init?.method} ${path}`);
        if (init?.method === "PATCH" && path === "/api/issues/i") closeTask();
        return Response.json(path === "/api/agents/me" ? { id: "a", companyId: "c" } : {});
      },
      t3: () => {
        start();
        return finished;
      },
    }), "127.0.0.1", 0);
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    const outcome = { code: 0, stdout: '{"status":"completed","reply":"Description"}', stderr: "", timedOut: false };
    try {
      if (!bridge.listening) await new Promise((resolve) => bridge.once("listening", resolve));
      const invoke = fetch(`http://127.0.0.1:${(bridge.address() as AddressInfo).port}/paperclip/bridge/run`, {
        method: "POST", headers: { authorization: "Bearer test", "content-type": "application/json" },
        body: JSON.stringify({ agentId: "a", runId: "r", context: { issueId: "i", paperclipWake: { issue: { id: "i", title: "Write a description" } } } }),
      });
      await started;
      await vi.advanceTimersByTimeAsync(25_000);
      const response = await Promise.race([
        invoke,
        new Promise<never>((_, reject) => AbortSignal.timeout(1000).addEventListener("abort", () =>
          reject(new Error("No HTTP response headers before Paperclip's 30-second deadline")))),
      ]);
      expect(response.status).toBe(200);
      expect(calls).not.toContain("PATCH /api/issues/i");
      if (client === "disconnect") await response.body!.cancel();
      finish(outcome);
      if (client === "read") expect(await response.json()).toMatchObject({ ok: true, code: 200 });
      await closed;
      expect(calls.slice(-2)).toEqual(["POST /api/issues/i/comments", "PATCH /api/issues/i"]);
    } finally {
      finish(outcome);
      vi.useRealTimers();
      bridge.closeAllConnections();
      await new Promise<void>((resolve) => bridge.close(() => resolve()));
    }
  });

  it("serves nothing else of the block: no status, no sync, no one-click sign-in", async () => {
    for (const [method, path] of [["GET", "/api/b/paperclip/status"], ["POST", "/api/b/paperclip/sync"], ["GET", "/api/b/paperclip/usage"], ["GET", "/paperclip/enter"]])
      expect((await at(path!, { method })).status, path).toBe(404);
  });
});
