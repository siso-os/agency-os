"use client";
import { UptimeChart } from "../charts/uptime-chart";

const data = ["Till", "Website", "Card machine"].flatMap((what, w) => Array.from({ length: 30 }, (_, i) => ({ what, day: `2026-11-${String(i + 1).padStart(2, "0")}`, up: w === 1 && i === 17 ? 0.93 : w === 2 && i === 8 ? 0.985 : 1 })));

export function UptimeChartExample() {
  return <UptimeChart data={data} label="what" x="day" value="up" title="One bad day in November" subtitle="Share of each day it worked" />;
}
