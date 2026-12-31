// @vitest-environment jsdom
// The block's usage page in a host: one row per person who asked, with their questions, answers, tokens and worth, a
// total, and the host's own words and refusal. Rendered under jsdom with the usage route answered by a stub.
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { describe, expect, it } from "vitest";
import UsagePage, { type Usage, type UsageKit } from "../../web/UsagePage.tsx";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const USAGE: Usage = {
  company: "Acme", days: 30,
  people: [
    { login: "minh", agents: ["MARKETING agent"], asks: 3, answered: 2, inputTokens: 12000, cachedInputTokens: 50000, outputTokens: 900, costCents: 41.25 },
    { login: "lan", agents: ["CEO agent", "SALES agent"], asks: 1, answered: 1, inputTokens: 3000, cachedInputTokens: 0, outputTokens: 200, costCents: 3.5 },
  ],
};

async function render(kit: UsageKit, words?: Parameters<typeof UsagePage>[0]["words"]) {
  const root = document.createElement("div");
  document.body.append(root);
  await act(async () => createRoot(root).render(h(UsagePage, { kit, words, locale: "en-GB" })));
  await act(async () => {});
  return root;
}
const cellsOf = (row: Element) => [...row.querySelectorAll("th,td")].map((c) => c.textContent);

describe("the usage page", () => {
  it("one row per person who asked, and a total", async () => {
    const asked: string[] = [];
    const root = await render({ call: async (path) => (asked.push(path), { kind: "ok", data: { data: USAGE } as never }) });
    expect(asked).toEqual(["/api/b/paperclip/usage?days=30"]);
    expect([...root.querySelectorAll("tbody tr")].map(cellsOf)).toEqual([
      ["minh", "MARKETING agent", "3", "2", "12,000", "50,000", "900", "US$0.41"],
      ["lan", "CEO agent, SALES agent", "1", "1", "3,000", "0", "200", "US$0.04"],
    ]);
    expect(cellsOf(root.querySelector("tfoot tr")!)).toEqual(["Total", "", "4", "3", "15,000", "50,000", "1,100", "US$0.45"]);
  });

  it("the host's words, and its refusal as it says it", async () => {
    const words = { title: "Trợ lý AI theo người", lead: "Trong {days} ngày qua.", login: "Tài khoản", agents: "Trợ lý", asks: "Câu hỏi", answered: "Đã trả lời", tokensIn: "Token vào", tokensCached: "Token nhớ đệm", tokensOut: "Token ra", cost: "Giá trị (USD)", total: "Tổng", empty: "Chưa ai hỏi.", loading: "Đang tải…" };
    const empty = await render({ call: async () => ({ kind: "ok", data: { data: { ...USAGE, people: [] } } as never }) }, words);
    expect([empty.querySelector("h1")!.textContent, empty.querySelector("p")!.textContent, empty.querySelector("[data-state=empty]")!.textContent]).toEqual(["Trợ lý AI theo người", "Trong 30 ngày qua.", "Chưa ai hỏi."]);
    const refused = await render({ call: async () => ({ kind: "error", status: 403, message: "Bạn không được làm việc này ở đây" }) });
    expect([refused.querySelector("[role=alert]")!.textContent, refused.querySelector("table")]).toEqual(["Bạn không được làm việc này ở đây", null]);
  });

  it("a host that draws refusals its own way gets the status and the words", async () => {
    const root = document.createElement("div");
    document.body.append(root);
    const kit: UsageKit = { call: async () => ({ kind: "error", status: 403, message: "Bạn không được làm việc này ở đây" }) };
    const renderError = (e: { status: number; message: string }) => h("section", { "data-refused": e.status }, e.message);
    await act(async () => createRoot(root).render(h(UsagePage, { kit, renderError })));
    await act(async () => {});
    expect([root.querySelector("[data-refused]")?.getAttribute("data-refused"), root.querySelector("[data-refused]")?.textContent, root.querySelector("[role=alert]")]).toEqual(["403", "Bạn không được làm việc này ở đây", null]);
  });
});
