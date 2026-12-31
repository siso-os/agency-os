"use client";
import { StatsBand } from "../arc/blocks/stats-band/stats-band";

export function StatsBandExample() {
  return (
    <StatsBand layout="divided" stats={[{ value: 23340, notation: "compact", decimals: 1, label: "Loaves this year", detail: "From three ovens", context: "Up from 14,100 the year before", visual: { kind: "trend", values: [141, 148, 139, 162, 171, 184, 196, 203, 221, 238, 257, 274] } }, { value: 38, suffix: " min", label: "From order to ready", detail: "On a weekday morning" }, { value: 35, label: "Towns we send to", visual: { kind: "map", points: [[-1.55, 53.8], [-0.1, 51.5], [105.85, 21.03]] } }]} />
  );
}
