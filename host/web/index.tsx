// @siso-blocks/host/web: optional web navigation between a host and a block. Written from the SISO spec in
// ../../README.md ("Optional web navigation"); nothing else was read for it.
//   - The host wraps its app in <BlockNavigationProvider>. Its nav calls useBlockNavigation(): it registers a DOM slot
//     with setSlot(el) and hides its own list while `claimed` is true. On phones or a folded rail it registers no slot.
//   - A block calls useToolNavSlot(active) and, when it gets an element, portals its own list into it. The element is a
//     box made for that block alone and removed when the block unmounts or goes inactive.
//   - No provider, or no slot: useToolNavSlot returns null and the block keeps its own list where it was.
//   - Unread counts: a block reports its own with useReportUnread(block, unread, mentions) (Chat does, as "chat"); the
//     host's nav reads them with useBlockUnread(block) for a badge. The last count stays after the block unmounts, so
//     the badge still shows while the person is elsewhere. No provider: reporting does nothing and the count reads 0.
// This browser entry never imports the Node/server contract (../src/index.ts).
import { createContext, createElement, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState, type ReactNode } from "react";

/** A block's unread messages and, of those, the ones that mention the person. */
export type BlockUnread = { unread: number; mentions: number };
const NO_UNREAD: BlockUnread = { unread: 0, mentions: 0 };

type Navigation = {
  slot: HTMLElement | null;
  setSlot(el: HTMLElement | null): void;
  claims: number;
  /** Take the slot; returns the release (safe to call twice). */
  claim(): () => void;
  unread: Record<string, BlockUnread>;
  reportUnread(block: string, counts: BlockUnread): void;
};

const NavigationContext = createContext<Navigation | null>(null);

export function BlockNavigationProvider({ children }: { children?: ReactNode }) {
  const [slot, setSlotState] = useState<HTMLElement | null>(null);
  const [claims, setClaims] = useState(0);
  const setSlot = useCallback((el: HTMLElement | null) => setSlotState(el), []);
  const claim = useCallback(() => {
    setClaims((n) => n + 1);
    let released = false;
    return () => {
      if (released) return;
      released = true;
      setClaims((n) => n - 1);
    };
  }, []);
  const [unread, setUnread] = useState<Record<string, BlockUnread>>({});
  const reportUnread = useCallback((block: string, counts: BlockUnread) => {
    setUnread((all) => {
      const was = all[block];
      if (was && was.unread === counts.unread && was.mentions === counts.mentions) return all;
      return { ...all, [block]: { unread: counts.unread, mentions: counts.mentions } };
    });
  }, []);
  const value = useMemo<Navigation>(() => ({ slot, setSlot, claims, claim, unread, reportUnread }), [slot, setSlot, claims, claim, unread, reportUnread]);
  return createElement(NavigationContext.Provider, { value }, children);
}

/** For the host's nav: register the slot (or null to withdraw it); hide the host's own list while `claimed`. */
export function useBlockNavigation(): { setSlot(el: HTMLElement | null): void; claimed: boolean } {
  const nav = useContext(NavigationContext);
  const setSlot = nav?.setSlot;
  const claimed = !!nav && !!nav.slot && nav.claims > 0;
  return useMemo(() => ({ setSlot: setSlot ?? (() => {}), claimed }), [setSlot, claimed]);
}

/** For a block: a box of its own inside the host's slot while `active`, or null (then keep the list where it is). */
export function useToolNavSlot(active = true): HTMLElement | null {
  const nav = useContext(NavigationContext);
  const slot = nav?.slot ?? null;
  const claim = nav?.claim;
  const [box, setBox] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!active || !slot || !claim) {
      setBox(null);
      return;
    }
    const el = slot.ownerDocument.createElement("div");
    el.setAttribute("data-block-nav", "");
    el.style.display = "flex";
    el.style.flexDirection = "column";
    el.style.flex = "1 1 auto";
    el.style.minHeight = "0";
    el.style.minWidth = "0";
    slot.appendChild(el);
    const release = claim();
    setBox(el);
    return () => {
      release();
      el.remove();
      setBox(null);
    };
  }, [active, slot, claim]);
  return box;
}

/** For a block: report its unread count (and mentions) to the host's nav. Safe without a provider. */
export function useReportUnread(block: string, unread: number, mentions: number): void {
  const report = useContext(NavigationContext)?.reportUnread;
  useLayoutEffect(() => {
    report?.(block, { unread, mentions });
  }, [report, block, unread, mentions]);
}

/** For the host's nav: a block's last reported unread count (zeros until it reports, or with no provider). */
export function useBlockUnread(block: string): BlockUnread {
  return useContext(NavigationContext)?.unread[block] ?? NO_UNREAD;
}
