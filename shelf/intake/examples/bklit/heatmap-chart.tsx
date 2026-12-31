"use client";
import { HeatmapCells, HeatmapChart, HeatmapTooltip, HeatmapXAxis, HeatmapYAxis } from "../charts/heatmap";

const DAY = 86_400_000, first = Date.UTC(2026, 5, 29);
const data = Array.from({ length: 24 }, (_, week) => ({
  bin: week,
  bins: Array.from({ length: 7 }, (_, day) => ({ bin: day, date: new Date(first + (week * 7 + day) * DAY), count: day > 4 ? (week * 3 + day) % 3 : Math.max(0, Math.round(6 + 5 * Math.sin(week / 3 + day))) })),
}));

export function HeatmapChartExample() {
  return (
    <HeatmapChart data={data}>
      <HeatmapCells cornerRadius={3} />
      <HeatmapXAxis />
      <HeatmapYAxis />
      <HeatmapTooltip />
    </HeatmapChart>
  );
}
