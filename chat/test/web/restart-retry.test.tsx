// @vitest-environment jsdom
// The chat while its server is away (a restart: the answer is 502 or 504, or none): the page says "Chat đang khởi động lại"
// with the reason in Vietnamese, asks again by itself every CHAT_RETRY_MS, and draws the chat when the server is back,
// with no reload (a page that got a 502 once used to stay dead).
// A .tsx file on purpose, like not-ready.test.tsx: it needs a DOM.
import { act, createElement as h, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Button, Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@siso-blocks/ui";
import { CHAT_RETRY_MS, ChatBlockPage, type ChatKit } from "../../web/index.tsx";

const part = ({ className, children }: { className?: string; children?: ReactNode }) => h("div", { className }, children);
const kit = {
  Button: Button as ChatKit["Button"], Textarea: () => null, Skeleton: part,
  Empty, EmptyHeader, EmptyMedia: EmptyMedia as ChatKit["EmptyMedia"], EmptyTitle, EmptyDescription,
} satisfies ChatKit;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const identity = { pubkey: "p", name: "Thử", username: "thu", can_manage: false, last_room: "general" };

let identityCalls = 0;
/** The server: away (502, then a dropped connection) for the first `away` identity reads, then back. */
function server(away: number) {
  return vi.fn(async (url: string) => {
    if (url.endsWith("/bridge/identity")) {
      identityCalls++;
      if (identityCalls <= away) { if (identityCalls % 2) return new Response("", { status: 502 }); throw new TypeError("fetch failed"); }
      return json(identity);
    }
    if (url.endsWith("/rooms")) return json({ rooms: [{ slug: "general", name: "Chung", category: "general", unread: 0, mentions: 0 }] });
    if (url.endsWith("/bots")) return json({ bots: [] });
    return json({ messages: [], next: null });
  });
}

async function mount() {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(h(ChatBlockPage, { kit, liveTransport: () => () => {} })));
  return { host, stop: () => { act(() => root.unmount()); host.remove(); } };
}

beforeEach(() => { identityCalls = 0; vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("chat while its server restarts", () => {
  it("says it is restarting, in Vietnamese, with the reason and a button", async () => {
    vi.stubGlobal("fetch", server(99));
    const { host, stop } = await mount();
    expect(host.querySelector("h1")?.textContent).toBe("Chat đang khởi động lại");
    expect(host.textContent).toContain("Thử lại sau một phút");
    expect([...host.querySelectorAll("button")].some((b) => b.textContent?.trim() === "Thử lại")).toBe(true);
    expect(host.textContent).not.toMatch(/502|Bad Gateway|fetch failed/);
    stop();
  });

  it("asks again by itself every CHAT_RETRY_MS while the server is away, and draws the chat once it answers", async () => {
    const fetcher = server(2);
    vi.stubGlobal("fetch", fetcher);
    const { host, stop } = await mount();
    expect(identityCalls).toBe(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(CHAT_RETRY_MS - 1); });
    expect(identityCalls, "not before the wait is over").toBe(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(identityCalls, "second ask").toBe(2);
    expect(host.querySelector("h1")?.textContent, "still away").toBe("Chat đang khởi động lại");
    await act(async () => { await vi.advanceTimersByTimeAsync(CHAT_RETRY_MS); });
    expect(identityCalls, "third ask").toBe(3);
    expect(host.textContent).not.toContain("Chat đang khởi động lại");
    expect(host.textContent).toContain("Chung");
    // The server is back: no more asks.
    await act(async () => { await vi.advanceTimersByTimeAsync(CHAT_RETRY_MS * 3); });
    expect(identityCalls).toBe(3);
    stop();
  });

  it("the button asks at once, without reloading the page", async () => {
    vi.stubGlobal("fetch", server(1));
    const { host, stop } = await mount();
    const button = [...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === "Thử lại")!;
    await act(async () => { button.click(); });
    expect(identityCalls).toBe(2);
    expect(host.textContent).not.toContain("Chat đang khởi động lại");
    stop();
  });

  it("a server that answers 'not set up' (404) or refuses the room is not a restart: no automatic asks", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => { identityCalls++; return json({ detail: "Relay tắt." }, 503); }));
    const { host, stop } = await mount();
    expect(host.querySelector("h1")?.textContent).toBe("Trò chuyện chưa sẵn sàng");
    await act(async () => { await vi.advanceTimersByTimeAsync(CHAT_RETRY_MS * 4); });
    expect(identityCalls).toBe(1);
    stop();
  });
});
