// Chat's per-file setup (test/env-setup.ts) on a relay that is slow to come up. The live suite restarts the test relay
// on purpose and, under emulation, it takes seconds to come back: without a wait the next file's first request gets
// "relay unreachable". Each case runs a child vitest over one fixture file
// (fixtures/first-request.ts) with chat's own setup file and a fake relay, so no Docker is needed.
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const VITEST_CLI = fileURLToPath(new URL("./vitest.mjs", import.meta.resolve("vitest/package.json")));
const scratch = mkdtempSync(join(tmpdir(), "blocks-chat-relay-setup-"));
const servers: Server[] = [];
afterEach(() => { for (const s of servers.splice(0)) s.close(); });

/** A fake relay that answers 503 until `readyAfterMs` (never, for Infinity), then the NIP-11 document. */
async function slowRelay(readyAfterMs: number): Promise<string> {
  const t0 = Date.now();
  const s = createServer((_req, res) => {
    if (Date.now() - t0 < readyAfterMs) return void res.writeHead(503).end("starting");
    res.writeHead(200, { "content-type": "application/nostr+json" }).end('{"name":"fake relay"}');
  });
  servers.push(s);
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
  return `http://127.0.0.1:${(s.address() as { port: number }).port}`;
}

/** One chat test file under chat's own setup, handed `chatEnv` the way test/global-setup.ts hands it. */
function chatFile(chatEnv: Record<string, string>): Promise<{ code: number | null; out: string }> {
  const config = join(scratch, `vitest-${Math.random().toString(36).slice(2)}.config.mjs`);
  writeFileSync(config, `export default ${JSON.stringify({
    root: ROOT,
    test: { include: ["chat/test/fixtures/first-request.ts"], setupFiles: ["chat/test/env-setup.ts"], provide: { chatEnv }, watch: false },
  })};\n`);
  // The child is a fresh vitest: none of this worker's own vitest or chat settings.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(VITEST|TINYPOOL|CHAT_|MINIO_|NODE_OPTIONS)/.test(k)));
  return new Promise((resolve) => {
    const p = spawn(process.execPath, [VITEST_CLI, "run", "--config", config], { cwd: ROOT, env: { ...env, NO_COLOR: "1", CI: "1" } });
    let out = "";
    p.stdout.on("data", (d) => (out += d));
    p.stderr.on("data", (d) => (out += d));
    p.on("close", (code) => resolve({ code, out }));
  });
}

describe("chat's test setup and a relay that is slow to come up", () => {
  it("waits for it before the file runs: the file's first request finds the relay up", async () => {
    const url = await slowRelay(2_000);
    const r = await chatFile({ CHAT_RELAY_URL: url });
    expect(r.code, r.out).toBe(0);
  }, 60_000);

  it("gives up after its limit and names the cause: the relay, the wait and its last answer", async () => {
    const url = await slowRelay(Infinity);
    const r = await chatFile({ CHAT_RELAY_URL: url, CHAT_RELAY_WAIT_MS: "1500" });
    expect(r.code).not.toBe(0);
    expect(r.out).toContain(`the chat test relay at ${url} did not answer in`);
    expect(r.out).toContain("last: answered 503");
  }, 60_000);
});
