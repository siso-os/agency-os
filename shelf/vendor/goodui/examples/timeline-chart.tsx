"use client";
import { TimelineChart } from "../goodui/timeline-chart";

export function TimelineChartExample() {
  return <TimelineChart title="The new shop" today="2026-11-16" rows={[{ label: "Building work", start: "2026-09-14", end: "2026-11-06", progress: 1, group: "Shop" }, { label: "Shelves", start: "2026-11-02", end: "2026-11-24", progress: 0.55, group: "Shop" }, { label: "Menu trials", start: "2026-10-12", end: "2026-11-20", progress: 0.8, group: "Kitchen" }, { label: "Hiring", start: "2026-10-19", end: "2026-11-27", progress: 0.6, group: "People" }, { label: "Doors open", start: "2026-12-05", milestone: true, group: "Shop" }]} />;
}
