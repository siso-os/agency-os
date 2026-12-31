"use client";
import { HoverCard, HoverCardProfile } from "../arc/hover-card/hover-card";

export function HoverCardExample() {
  return (
    <p>Asked by <HoverCard content={<HoverCardProfile name="Maya Chen" role="Head baker, Harbour Street" stats={[{ label: "Orders", value: 12 }]} />}><button type="button" style={{ color: "var(--sys-action-ink)", fontWeight: 600 }}>Maya</button></HoverCard> this morning.</p>
  );
}
