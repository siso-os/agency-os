"use client";
import { InViewTitle } from "../arc/in-view-title/in-view-title";

export function InViewTitleExample() {
  return (
    <div style={{ fontSize: 44, fontWeight: 650, lineHeight: 1.05 }}><InViewTitle variant="line" text="Everything your morning needs" lines={["Everything your", "morning needs"]} /></div>
  );
}
