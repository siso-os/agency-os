// The chat test setup waits for a relay that is slow to start, and names the cause when it gives up (test/relay-wait.ts).
// No relay or Docker needed: a stand-in on loopback refuses, then answers 503, then the relay's 200.
import { createServer, type Server } from "node:http";
import { describe, expect, it } from "vitest";
import { waitForRelay } from "./relay-wait.ts";

const listen = (s: Server) => new Promise<number>((res) => s.listen(0, "127.0.0.1", () => res((s.address() as { port: number }).port)));
const close = (s: Server) => new Promise<void>((res) => s.close(() => res()));

describe("the chat test relay wait", () => {
  it("waits for a relay that answers 503 for 1.5 s and then starts", async () => {
    const t0 = Date.now();
    const s = createServer((_, res) => {
      if (Date.now() - t0 < 1500) res.writeHead(503).end("starting");
      else res.writeHead(200, { "content-type": "application/nostr+json" }).end("{}");
    });
    const port = await listen(s);
    try {
      const up = await waitForRelay(`http://127.0.0.1:${port}`, { timeoutMs: 10_000, everyMs: 200 });
      expect(up.ms).toBeGreaterThanOrEqual(1300);
      expect(up.tries).toBeGreaterThan(2);
    } finally {
      await close(s);
    }
  });

  it("waits for a relay whose port opens late (connection refused first)", async () => {
    const s = createServer((_, res) => res.writeHead(200).end("{}"));
    const port = await listen(s);
    await close(s); // the port is free: refused until the relay binds it again
    setTimeout(() => s.listen(port, "127.0.0.1"), 1200);
    try {
      const up = await waitForRelay(`http://127.0.0.1:${port}`, { timeoutMs: 10_000, everyMs: 200 });
      expect(up.ms).toBeGreaterThanOrEqual(1000);
    } finally {
      if (s.listening) await close(s);
    }
  });

  it("gives up after its limit and names the relay, the wait and the last error", async () => {
    const s = createServer((_, res) => res.writeHead(200).end("{}"));
    const port = await listen(s);
    await close(s);
    const err = await waitForRelay(`http://127.0.0.1:${port}`, { timeoutMs: 1500, everyMs: 300 }).then(() => null, (e: Error) => e);
    expect(err?.message).toMatch(new RegExp(`^the chat test relay at http://127\\.0\\.0\\.1:${port} did not answer in [12] s \\(\\d+ tries; last: ECONNREFUSED\\)$`));
  });

  it("names the last answer when the relay answers but never with 200", async () => {
    const s = createServer((_, res) => res.writeHead(502).end("bad gateway"));
    const port = await listen(s);
    try {
      const err = await waitForRelay(`http://127.0.0.1:${port}`, { timeoutMs: 1200, everyMs: 300 }).then(() => null, (e: Error) => e);
      expect(err?.message).toContain("last: answered 502");
    } finally {
      await close(s);
    }
  });
});
