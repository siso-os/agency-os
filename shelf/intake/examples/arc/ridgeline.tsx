"use client";
import { Ridgeline } from "../arc/ridgeline/ridgeline";

export function RidgelineExample() {
  return (
    <Ridgeline label="Minutes from order to ready, by shop" unit=" min" series={["Harbour Street", "Old Mill", "Kestrel Park"].map((label, at) => ({ id: String(at), label, values: Array.from({ length: 140 }, (_, i) => 14 + at * 5 + 6 * Math.sin(i * 1.7) + 4 * Math.sin(i * .37) + (i % 9 === 0 ? 9 : 0)) }))} />
  );
}
