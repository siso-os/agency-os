"use client";
import { BurndownChart } from "../charts/burndown-chart";

const data = [120, 112, 104, 98, 85, 77, 70, null, null, null].map((left, i) => ({ day: `2026-12-${String(i + 7).padStart(2, "0")}`, left }));

export function BurndownChartExample() {
  return <BurndownChart data={data} x="day" remaining="left" unit="jobs" ideal projection title="At this pace, 45 jobs are left on opening day" subtitle="Jobs left before the shop opens" height={300} />;
}
