// @vitest-environment jsdom
// The docs screen speaks the language its host asks for, and a doc opens on the page with its own text. A host that
// asks for English (SISO's box: <html lang="en">) gets the list of docs in English and no Vietnamese anywhere; a host
// that asks for Vietnamese, or says nothing (an older host), gets the Vietnamese it always had. Rendered under jsdom with
// the kit's real parts and the docs API answered by a stub: no database, no AFFiNE.
import { act, createElement as h } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
import { screenCall } from "@siso-blocks/host/web/screen";
import { Button, Empty, EmptyDescription, EmptyHeader, EmptyTitle, Input, Skeleton, StatusBadge, getLocale, setLocale, type Locale } from "@siso-blocks/ui";
import DocsPage, { type DocsKit } from "../../web/DocsPage.tsx";
import { VIETNAMESE } from "../../../host/testkit/words.ts";

const kit: DocsKit = { call: (path, init) => screenCall(path, init, getLocale()), Button, Input, Skeleton, StatusBadge, Empty, EmptyHeader, EmptyTitle, EmptyDescription };
const WS = "http://docs.test/workspace/ws-1";
const ANSWERS: Record<string, unknown> = {
  "/api/b/docs/status": { configured: true, affine: true, bridge: true, version: "0.27.4", workspace: { id: "ws-1", name: "Demo", url: WS }, openUrl: "http://docs.test/oidc/docs/start", member: null, canManage: false, canWrite: true },
  "/api/b/docs/templates": { templates: [] },
  "/api/b/docs/docs": { docs: [{ id: "d-1", title: "How we work", updatedAt: "2026-11-14T20:09:00Z", url: `${WS}/d-1` }] },
  "/api/b/docs/docs/d-1": { id: "d-1", title: "How we work", markdown: "Write procedures here, one page each.\n\n## Before you start\n- Read the last one\n", url: `${WS}/d-1` },
};

/** Everything a person reads or hears: the text, and every label, title and placeholder. */
function words(root: HTMLElement): string {
  const attrs = [...root.querySelectorAll("*")].flatMap((e) => ["aria-label", "title", "placeholder"].map((a) => e.getAttribute(a) ?? ""));
  return [root.textContent ?? "", ...attrs].join(" | ");
}

const until = async (host: HTMLElement, test: () => boolean) => {
  for (let i = 0; i < 200 && !test(); i++) await act(() => new Promise((r) => setTimeout(r, 10)));
};

async function open(locale: Locale): Promise<{ list: string; reader: string; address: string; frames: number }> {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  setLocale(locale);
  window.history.replaceState(null, "", "/b/docs");
  vi.stubGlobal("fetch", vi.fn(async (input: string | URL) => {
    const path = String(input).replace(/\?.*$/, "");
    const body = ANSWERS[path];
    return new Response(JSON.stringify(body ?? { detail: "not here" }), { status: body ? 200 : 404, headers: { "content-type": "application/json" } });
  }));
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  await act(async () => root.render(h(DocsPage, { kit, hostName: "Demo" })));
  await until(host, () => !!host.querySelector('[data-docs-list] button[title*="How we work"]'));
  const list = words(host);
  // The first view is the list, not the editor's frame.
  const frames = host.querySelectorAll("iframe").length;
  await act(async () => (host.querySelector('[data-docs-list] button[title*="How we work"]') as HTMLButtonElement).click());
  await until(host, () => /Write procedures here/.test(host.querySelector("[data-docs-reader]")?.textContent ?? ""));
  const reader = words(host.querySelector("[data-docs-reader]") as HTMLElement);
  const address = window.location.search;
  act(() => root.unmount());
  host.remove();
  return { list, reader, address, frames };
}

afterEach(() => {
  vi.unstubAllGlobals();
  setLocale("vi");
});

describe("the docs screen", () => {
  it("English when the host asks for it: the list of docs, then one doc open with its text, no Vietnamese anywhere", async () => {
    const seen = await open("en");
    expect(seen.frames).toBe(0);
    expect(seen.list).toContain("Recently updated");
    expect(seen.list).toContain("How we work");
    expect(seen.list.match(VIETNAMESE)?.[0] ?? null, seen.list).toBeNull();
    expect(seen.address).toBe("?doc=d-1");
    expect(seen.reader).toContain("Write procedures here, one page each.");
    expect(seen.reader).toContain("Before you start");
    expect(seen.reader).toContain("Edit in AFFiNE");
    expect(seen.reader.match(VIETNAMESE)?.[0] ?? null, seen.reader).toBeNull();
  });

  it("Vietnamese when the host asks for it (and on a host that says nothing, the kit's default)", async () => {
    const seen = await open("vi");
    expect(seen.list).toContain("Trang mới cập nhật");
    expect(seen.reader).toContain("Sửa trong AFFiNE");
    expect(seen.reader).toContain("Write procedures here, one page each.");
  });
});
