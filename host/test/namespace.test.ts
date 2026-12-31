// host/bin/namespace.mjs: the white-label rename is pure and bijective. The upstream scope is spelled in two halves here
// so this file, a block's own test, is itself unchanged by a partner's render.
import { describe, expect, it } from "vitest";
// @ts-expect-error plain .mjs, no types
import * as ns from "../bin/namespace.mjs";

const UP = "@siso" + "-blocks";
const CORE = "@core" + "-blocks";
const profile = ns.makeProfile({ scope: "@zz-fixture", prefix: "block-", overrides: { ui: "@zz-fixture/ui-base" } }, ["host", "ui", "ui-kit", "docs"]);

describe("the white-label namespace", () => {
  it("renders every upstream package name into the partner's scope, with its prefix, an override, and a subpath untouched", () => {
    const src = `import a from "${UP}/docs";\nimport "${UP}/ui/styles.css";\nimport k from "${UP}/ui-kit";\n"${UP}/host": "0.1.0"\n`;
    expect(ns.render(src, profile)).toBe(`import a from "@zz-fixture/block-docs";\nimport "@zz-fixture/ui-base/styles.css";\nimport k from "@zz-fixture/block-ui-kit";\n"@zz-fixture/block-host": "0.1.0"\n`);
  });

  it("the old @core-blocks scope renders the same way, and comes back as the upstream scope", () => {
    expect(ns.render(`${CORE}/docs`, profile)).toBe("@zz-fixture/block-docs");
    expect(ns.unrender("@zz-fixture/block-docs", profile)).toBe(`${UP}/docs`);
  });

  it("unrender(render(file)) is the file, byte for byte, for text with any bytes in it", () => {
    const files = [
      `{"name": "${UP}/docs", "dependencies": {"${UP}/ui": "^0.1.0", "${UP}/ui-kit": "0.1.0"}}\n`,
      `// ${UP}/ui/ is a prefix of ${UP}/ui-kit/ and not the same package\nimport "${UP}/ui/a";import "${UP}/ui-kit/b"\r\n`,
      `no package names at all, đồng ₫ — Hà Nội \u0000 binary-ish`,
      `${UP}/ trailing slash, ${UP}/Upper, x${UP}/docs, ${UP}.dev, ${UP}-extra/docs\n`,
      "",
    ];
    for (const f of files) expect(ns.unrender(ns.render(f, profile), profile)).toBe(f);
    for (const f of files) {
      const buf = Buffer.from(f, "utf8");
      expect(ns.unrenderBuffer(ns.renderBuffer(buf, profile), profile).equals(buf)).toBe(true);
    }
    const bin = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0xff, 0xfe, ...Buffer.from(`${UP}/docs`)]);
    expect(ns.renderBuffer(bin, profile).equals(bin)).toBe(true); // a binary file (a NUL byte) is never touched
  });

  it("is deterministic and idempotent on what it has no name for", () => {
    const f = `import "${UP}/docs"`;
    expect(ns.render(f, profile)).toBe(ns.render(f, profile));
    expect(ns.render("nothing here", profile)).toBe("nothing here");
    expect(ns.unrender(`import "${UP}/docs"`, profile)).toBe(`import "${UP}/docs"`); // an upstream name in a partner file is left as it is
  });

  it("refuses to render a file that already holds a partner package name, since the way back would be ambiguous", () => {
    expect(() => ns.render(`import "@zz-fixture/block-docs"`, profile)).toThrow(/already holds/);
    expect(() => ns.render(`import "@zz-fixture/ui-base"`, profile)).toThrow(/already holds/);
    expect(ns.roundTrips(`import "@zz-fixture/ui-base"`, profile)).toBe(false);
    expect(ns.roundTrips(`import "${UP}/docs"`, profile)).toBe(true);
  });

  it("an override never reaches a longer name that starts the same", () => {
    expect(ns.unrender("@zz-fixture/ui-base-extra and @zz-fixture/ui-base/x and @zz-fixture/ui-base", profile)).toBe(`@zz-fixture/ui-base-extra and ${UP}/ui/x and ${UP}/ui`);
  });

  it("validates the profile: a scope of its own, names that do not collide", () => {
    expect(() => ns.makeProfile({ scope: UP })).toThrow(/upstream scope/);
    expect(() => ns.makeProfile({ scope: "zz-fixture" })).toThrow(/npm scope/);
    expect(() => ns.makeProfile({ scope: "@zz-fixture", overrides: { ui: `${UP}/ui` } })).toThrow(/upstream name/);
    expect(() => ns.makeProfile({ scope: "@zz-fixture", overrides: { ui: "@zz-fixture/x", docs: "@zz-fixture/x" } })).toThrow(/both/);
    expect(() => ns.makeProfile({ scope: "@zz-fixture", overrides: { ui: "@zz-fixture/block-docs" } }, ["ui", "docs"])).toThrow(/both|reads as/);
    expect(() => ns.makeProfile({ scope: "@zz-fixture", prefix: "" }, ["ui", "docs"])).not.toThrow();
    expect(() => ns.makeProfile({ scope: "@zz-fixture", prefix: "", overrides: { ui: "@zz-fixture/docs" } }, ["ui", "docs"])).toThrow(/both/);
  });

  it("brandHits names the upstream's own words in a rendered file, in any case", () => {
    const [blocks, repo, os, up] = ["siso" + "-blocks", "demo" + "/siso-sample", "siso-os" + "/siso-", "siso-upgrade" + "/"];
    const text = `ok\nimport "${UP}/docs"\nsee ${repo} and ${os}blocks\nbranch ${up}v1\nclass Si${"so"}Chart; ${"SI" + "SO"}_TOKEN\n`;
    expect(ns.brandHits(text).map((h: { line: number; token: string }) => `${h.line}:${h.token}`)).toEqual([
      `2:${UP}/docs`, `3:${repo}`, `3:${os}blocks`, `4:${up}v1`, `5:Si${"so"}Chart`, `5:${"SI" + "SO"}_TOKEN`,
    ]);
    expect(ns.brandHits(ns.render(`import "${UP}/docs"`, profile))).toEqual([]);
    expect(ns.brandHits(`import "../${blocks}"`).length).toBe(1);
  });

  it("allows only the listed old names, and only where each is allowed", () => {
    const kept = `si${"so"}UserId`;
    expect(ns.fileBrandHits("paperclip/src/people.ts", `const a = x.${kept};`)).toEqual([]);
    expect(ns.fileBrandHits("sheets/src/server.ts", `const a = x.${kept};`).length).toBe(1);
    expect(ns.fileBrandHits(`ui/src/si${"so"}/a.ts`, "export {};").map((h: { line: number }) => h.line)).toEqual([0]);
    expect(ns.fileBrandHits(`ui/src/Si${"so"}.png`, null).length).toBe(1);
  });
});
