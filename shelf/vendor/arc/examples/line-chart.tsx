"use client";
import { LineChart } from "../arc/line-chart/line-chart";

export function LineChartExample() {
  return (
    <LineChart label="Orders a day" series={[{ key: "now", label: "This week" }, { key: "before", label: "Last week", dashed: true }]} data={[["Mon", 120, 98], ["Tue", 142, 104], ["Wed", 131, 110], ["Thu", 158, 121], ["Fri", 190, 149], ["Sat", 214, 176], ["Sun", 122, 118]].map(([day, now, before], i) => ({ key: `2026-12-${14 + i}`, label: `${day} ${14 + i} Dec`, axisLabel: String(day), values: { now: Number(now), before: Number(before) } }))} />
  );
}
