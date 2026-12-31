import { readFileSync } from "node:fs";
import { defineConfig } from "vitest/config";
import { Evenly } from "./bin/shards.ts";

// The kit's region is neutral (UTC, English); every suite here was written for a host in Hà Nội, so ui/test/setup-region.ts
// sets that region before each file. Every block's suite on real Postgres (DATABASE_URL_TEST; each file makes and drops its own database). Two projects,
// one `npm test`: every block but chat, and chat on its own setup (one Buzz relay container per run when Docker is
// there, else CHAT_TEST_RELAY_URL; with neither the relay tests skip and say why). The ui kit's DOM tests pick jsdom
// per file (// @vitest-environment jsdom), as do block web render tests (<block>/test/**/*.test.tsx).
/** The file bin/ci-run.mjs gives a part of its own, left out of its numbered parts. `--exclude` does not reach a project (vitest 5.1). */
const elsewhere = process.env.TESTED_ELSEWHERE ? [process.env.TESTED_ELSEWHERE] : [];
/** The files of one part, by their whole names, as a JSON list in this file. A name on the command line also starts the file whose name goes on after it:
 *  `workspace-look.test.ts` brings `workspace-look.test.tsx`, and a part that finds one more than it asked for has no result. */
const named: string[] | undefined = process.env.TESTS_NAMED ? JSON.parse(readFileSync(process.env.TESTS_NAMED, "utf8")) : undefined;

export default defineConfig({
  test: {
    fileParallelism: true,
    sequence: { sequencer: Evenly },
    // For the names above only: a test that starts Vitest itself brings its own.
    env: { TESTS_NAMED: "" },
    // Vitest hands every stylesheet over empty. The web shop's server sends this one with each page, and a page without it is not the page a customer sees.
    css: { include: [/\/(?:shop|docs)\/sheet\.css/] },
    maxWorkers: 3,
    testTimeout: 180_000,
    hookTimeout: 180_000,
    globalSetup: ["host/test/kit-setup.ts"],
    projects: [
      {
        extends: true,
        test: { name: "blocks", setupFiles: ["ui/test/setup-region.ts"], include: named ?? ["bin/test-check-sh.mjs", "*/test/**/*.test.ts", "*/test/**/*.test.tsx", "bos/workspace/src/**/*.test.ts"], exclude: ["chat/**", "**/node_modules/**", ...elsewhere] },
      },
      {
        extends: true,
        test: {
          name: "chat",
          include: named ?? ["chat/test/**/*.test.ts", "chat/test/web/**/*.test.tsx"],
          globalSetup: ["chat/test/global-setup.ts"],
          setupFiles: ["ui/test/setup-region.ts", "chat/test/env-setup.ts"],
          testTimeout: 120_000,
          hookTimeout: 180_000,
        },
      },
    ],
  },
});
