// Wait for the test relay to answer, and say why when it never does. The box runs the pinned relay (an amd64 image)
// under emulation in a small Docker VM: it can take a minute to start, and the live suite restarts it on purpose, so
// the next file finds it still down ("relay unreachable"). global-setup.ts waits
// once the container is up; env-setup.ts waits again before every chat test file.
import { execFileSync } from "node:child_process";

export type RelayWait = { ms: number; tries: number };

/** What Docker says about the relay container, in one line ("" without Docker or a container name). */
export function containerState(name: string | undefined): string {
  if (!name) return "";
  try {
    const state = execFileSync("docker", ["inspect", "--format", "{{.State.Status}} oom={{.State.OOMKilled}} exit={{.State.ExitCode}} restarts={{.RestartCount}}", name], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 10_000 }).trim();
    let logs = "";
    try {
      logs = execFileSync("docker", ["logs", "--tail", "5", name], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], timeout: 10_000 }).trim().split("\n").join(" | ");
    } catch { /* no logs */ }
    return `container ${name}: ${state}${logs ? `; last log lines: ${logs.slice(0, 400)}` : ""}`;
  } catch (e) {
    return `container ${name}: docker inspect failed (${String((e as Error).message ?? e).split("\n")[0]})`;
  }
}

/**
 * Ask the relay (GET <url>, NIP-11) every `everyMs` until it answers 2xx, for at most `timeoutMs`. Gives up with an
 * error that names the relay, how long it waited, the last answer or error, and the container's state.
 */
export async function waitForRelay(url: string, o: { timeoutMs?: number; everyMs?: number; container?: string } = {}): Promise<RelayWait> {
  const timeoutMs = o.timeoutMs ?? 120_000;
  const everyMs = o.everyMs ?? 500;
  const t0 = Date.now();
  let tries = 0;
  let last = "no answer yet";
  for (;;) {
    tries++;
    try {
      const r = await fetch(url, { headers: { accept: "application/nostr+json" }, signal: AbortSignal.timeout(Math.min(5_000, Math.max(1_000, timeoutMs))) });
      await r.arrayBuffer().catch(() => undefined);
      if (r.ok) return { ms: Date.now() - t0, tries };
      last = `answered ${r.status}`;
    } catch (e) {
      const err = e as Error & { cause?: { code?: string; message?: string } };
      last = err.cause?.code ?? err.cause?.message ?? err.name ?? String(e);
    }
    if (Date.now() - t0 + everyMs > timeoutMs) break;
    await new Promise((r) => setTimeout(r, everyMs));
  }
  const state = containerState(o.container);
  throw new Error(`the chat test relay at ${url} did not answer in ${Math.round((Date.now() - t0) / 1000)} s (${tries} tries; last: ${last})${state ? `; ${state}` : ""}`);
}
