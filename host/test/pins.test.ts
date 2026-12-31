// A block that pins a sibling at another version than the sibling's own fails here, before a release's `npm ci` does
// (host/test/pins.ts). Reads this tree's package.json files and package-lock.json; no network, no database.
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { pinProblems } from "./pins.ts";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

describe("sibling pins", () => {
  it("every block pins each sibling at that sibling's own version, in package.json and in package-lock.json", () => {
    expect(pinProblems(ROOT)).toEqual([]);
  });

  it("names a stale pin (chat on ui 0.2.0 after ui went to 0.2.1)", async () => {
    const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const dir = mkdtempSync(join(tmpdir(), "blocks-pins-"));
    try {
      const put = (p: string, v: unknown) => {
        mkdirSync(join(dir, p, ".."), { recursive: true });
        writeFileSync(join(dir, p), JSON.stringify(v));
      };
      put("package.json", { workspaces: ["ui", "chat"] });
      put("ui/package.json", { name: "@siso-blocks/ui", version: "0.2.1" });
      put("chat/package.json", { name: "@siso-blocks/chat", version: "0.4.0", dependencies: { "@siso-blocks/ui": "0.2.0", react: "19.3.1" } });
      put("package-lock.json", { packages: { chat: { version: "0.4.0", dependencies: { "@siso-blocks/ui": "0.2.0" } } } });
      expect(pinProblems(dir)).toEqual([
        "chat/package.json dependencies: @siso-blocks/ui 0.2.0, but ui/package.json is 0.2.1",
        'package-lock.json packages["chat"] dependencies: @siso-blocks/ui 0.2.0, but ui/package.json is 0.2.1',
      ]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
