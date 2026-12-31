// Every word the sheets screen shows goes through its catalogs (web/words.ts, keyed by the Vietnamese, and
// web/i18n.ts), so a host that asks for English gets no Vietnamese: a Vietnamese literal anywhere else in web/ fails,
// and so does a sheetWords("…") key with no English beside it. The same scan as chat's and docs'.
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { vietnameseOutside } from "../../../host/testkit/words.ts";
import { SHEET_WORDS_EN } from "../../web/words.ts";

describe("sheets screen words", () => {
  const { files, found, keys } = vietnameseOutside(fileURLToPath(new URL("../../web/", import.meta.url)), ["words.ts", "i18n.ts"], "sheetWords");

  it("has no Vietnamese outside its catalogs (web/words.ts, web/i18n.ts)", () => {
    expect(files).toBeGreaterThan(3);
    expect(found).toEqual([]);
  });

  it("has English for every sheetWords key", () => {
    expect(keys.size).toBeGreaterThan(200);
    expect([...keys].filter((k) => !Object.hasOwn(SHEET_WORDS_EN, k))).toEqual([]);
  });
});
