// Every word the docs screen shows is in its catalog (web/words.ts, Vietnamese and English), so a host that asks for
// English gets no Vietnamese; the same scan as chat's.
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { vietnameseOutside } from "../../host/testkit/words.ts";

describe("docs screen words", () => {
  it("has no Vietnamese outside its catalog (web/words.ts)", () => {
    const { files, found } = vietnameseOutside(fileURLToPath(new URL("../web/", import.meta.url)), ["words.ts"]);
    expect(files).toBeGreaterThan(3);
    expect(found).toEqual([]);
  });
});
