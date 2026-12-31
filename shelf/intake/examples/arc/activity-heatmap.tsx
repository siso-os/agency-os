"use client";
import { useState } from "react";
import { ActivityHeatmap } from "../arc/activity-heatmap/activity-heatmap";

const days = Array.from({ length: 365 }, (_, i) => ({ date: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10), count: (i * 7) % 11 > 7 ? 0 : (i * 13) % 9 }));

export function ActivityHeatmapExample() {
  const [chosen, setChosen] = useState<string | null>(null);
  return <ActivityHeatmap days={days} label="Orders in 2026" period="2026" selectedDate={chosen} onSelectDate={setChosen} />;
}
