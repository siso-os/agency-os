"use client";
import { ActivityHeatmap } from "../ui/activity-heatmap";

const data = Array.from({ length: 365 }, (_, i) => ({ date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), count: (i * 37) % 11 < 4 ? 0 : ((i * 53) % 13) + (i % 7 > 4 ? 6 : 0) }));

export function ActivityHeatmapExample() {
  return <ActivityHeatmap data={data} startDate="2026-01-01" endDate="2026-12-31" unit="orders" />;
}
