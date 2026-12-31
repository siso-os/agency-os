"use client";
import { TimelineChart } from "../charts/timeline-chart";

const data = ([["Lease signed", "2026-09-04", null, "Shop"], ["Building work", "2026-09-14", "2026-11-06", "Shop"], ["Ovens in", "2026-11-10", null, "Kitchen"], ["Menu trials", "2026-10-12", "2026-11-20", "Kitchen"], ["Hiring", "2026-10-19", "2026-11-27", "People"], ["Doors open", "2026-12-05", null, "Shop"]] as const).map(([label, date, end, lane]) => ({ label, date, end, lane }));

export function TimelineChartExample() {
  return <TimelineChart data={data} date="date" end="end" label="label" lane="lane" today="2026-11-16" title="Two weeks from opening" subtitle="The new shop in Ripon" />;
}
