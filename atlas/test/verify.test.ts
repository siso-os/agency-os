// The verification kit stays true: FEATURE-MAP.md and the agent driver name the same features, and every journey
// passes on the fixture house. A feature added to one and not the other fails here, with the fix in the message.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const DRIVER = fileURLToPath(new URL("../verify/atlas-agent.mjs", import.meta.url));
const MAP = readFileSync(new URL("../FEATURE-MAP.md", import.meta.url), "utf8");
const run = (...args: string[]) => spawnSync(process.execPath, [DRIVER, ...args], { encoding: "utf8", timeout: 60_000 });

describe("the verification kit", () => {
  it("has a journey for every feature in FEATURE-MAP.md, and a heading for every journey", () => {
    const mapped = [...MAP.matchAll(/^## ([a-z][a-z-]*) — /gm)].map((m) => m[1]!);
    const driven = run("features").stdout.trim().split("\n").map((l) => l.split(/\s+/)[0]!);
    const unmapped = driven.filter((id) => !mapped.includes(id)).map((id) => `journey "${id}" has no "## ${id} — ..." heading in FEATURE-MAP.md: add one with Reach, Drive, Proves and Gotchas`);
    const undriven = mapped.filter((id) => !driven.includes(id)).map((id) => `FEATURE-MAP.md lists "${id}" but atlas-agent.mjs has no journey for it: add journeys.${id} and FEATURES.${id}`);
    expect(mapped.length).toBeGreaterThanOrEqual(3);
    expect([...unmapped, ...undriven]).toEqual([]);
  });

  it("declares the driver the map's readers run", () => {
    expect(MAP).toMatch(/^Driver: `node atlas\/verify\/atlas-agent\.mjs`/m);
  });

  it("passes every journey on the fixture house", () => {
    const r = run("check");
    const failed = r.stdout.split("\n").filter((l) => l.startsWith("FAIL"));
    expect({ status: r.status, failed, stderr: r.stderr.trim() }).toEqual({ status: 0, failed: [], stderr: "" });
  });
});
