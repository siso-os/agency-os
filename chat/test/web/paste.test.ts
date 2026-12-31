// A screenshot pasted (Ctrl+V / Cmd+V) or dropped into the chat's message box is taken as a file to send, named by the
// minute; words pasted are not touched. No database, no relay.
import { describe, expect, it } from "vitest";
import { isPictureName, pastedImage } from "../../web/paste.ts";

const data = (...files: File[]) => ({ files });
const AT = new Date("2026-12-08T09:15:42Z");

describe("pasting a screenshot into a room", () => {
  it("takes the first picture on the clipboard and names it by the time, with the type kept", () => {
    const shot = pastedImage(data(new File(["x"], "image.png", { type: "image/png" })), AT)!;
    expect(shot.name).toBe("anh-chup-20261208-091542.png");
    expect(shot.type).toBe("image/png");
    expect(pastedImage(data(new File(["x"], "a.jpg", { type: "image/jpeg" })), AT)!.name).toBe("anh-chup-20261208-091542.jpg");
  });

  it("leaves words, other files and an empty clipboard alone", () => {
    expect(pastedImage(data(), AT)).toBeNull();
    expect(pastedImage(null, AT)).toBeNull();
    expect(pastedImage(data(new File(["x"], "bang.xlsx", { type: "application/vnd.ms-excel" })), AT)).toBeNull();
  });

  it("draws a message's picture as a thumbnail by its name", () => {
    expect(isPictureName("anh-chup-20261208-091542.png")).toBe(true);
    expect(isPictureName("Anh.JPEG")).toBe(true);
    expect(isPictureName("bao-cao.pdf")).toBe(false);
    expect(isPictureName(undefined)).toBe(false);
  });
});
