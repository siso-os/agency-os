// @vitest-environment jsdom
// The chat screen speaks the language its host asks for. A host that asks for English (SISO's box: <html lang="en">,
// host/src/screen.ts) gets no Vietnamese on the screen, in its text or its labels; a host that asks for Vietnamese, or
// says nothing (an older host), gets the Vietnamese it always had. Rendered under jsdom with the kit's real parts and
// the chat API answered by a stub: no database, no relay. The screen opens the one room, general, which is empty.
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button, Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle, Skeleton, Textarea, setLocale, type Locale } from "@siso-blocks/ui";
import { ChatBlockPage, type ChatKit } from "../../web/index.tsx";

const kit = { Button, Textarea, Skeleton, Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription } as unknown as ChatKit;
const VIETNAMESE = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/iu;
const ANSWERS: Record<string, unknown> = {
  "/api/b/chat/bridge/identity": { pubkey: "ab".repeat(32), name: "Agent Zero", username: "agent-zero", can_manage: false, last_room: null },
  "/api/b/chat/rooms": { rooms: [{ slug: "general", name: "general", about: "General talk", unread: 0, mentions: 0, open_to: null, category: "general" }] },
  "/api/b/chat/bots": { bots: [] },
  "/api/b/chat/rooms/general/messages": { messages: [], next: null },
};

class NoStream {
  onopen: (() => void) | null = null;
  onerror: (() => void) | null = null;
  onmessage: (() => void) | null = null;
  addEventListener() {}
  removeEventListener() {}
  close() {}
}

/** Everything a person reads or hears: the text, and every label, title and placeholder. */
function words(root: HTMLElement): string {
  const attrs = [...root.querySelectorAll("*")].flatMap((e) => ["aria-label", "title", "placeholder"].map((a) => e.getAttribute(a) ?? ""));
  return [root.textContent ?? "", ...attrs].join(" | ");
}

async function render(locale: Locale): Promise<string> {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  setLocale(locale);
  vi.stubGlobal("EventSource", NoStream);
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL) => {
    const path = String(input).replace(/\?.*$/, "");
    const body = ANSWERS[path];
    return new Response(JSON.stringify(body ?? { detail: "not here" }), { status: body ? 200 : 404, headers: { "content-type": "application/json" } });
  }));
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(h(ChatBlockPage, { kit, signInPath: "/sign-in" })));
  for (let i = 0; i < 100 && !/#general/.test(host.textContent ?? ""); i++) await act(() => new Promise((r) => setTimeout(r, 10)));
  const seen = words(host);
  act(() => root.unmount());
  host.remove();
  return seen;
}

afterEach(() => {
  vi.unstubAllGlobals();
  setLocale("vi");
});

describe("the chat screen's language", () => {
  it("English when the host asks for it: the rooms and the empty room, with no Vietnamese anywhere", async () => {
    const seen = await render("en");
    expect(seen).toContain("No messages in #general yet");
    expect(seen).toContain("Message #general · type @ to mention someone");
    expect(seen.match(VIETNAMESE)?.[0] ?? null, seen).toBeNull();
  });

  it("Vietnamese when the host asks for it (and on a host that says nothing, the kit's default)", async () => {
    const seen = await render("vi");
    expect(seen).toContain("Chưa có tin nhắn nào trong #general");
    expect(seen).toContain("Nhắn #general · gõ @ để nhắc tên");
    expect(seen).not.toContain("No messages");
  });
});
