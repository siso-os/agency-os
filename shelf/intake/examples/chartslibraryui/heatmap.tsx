"use client";
import { Heatmap } from "../charts/heatmap";

const hours = ["9", "10", "11", "12", "13", "14", "15", "16", "17"], days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const data = days.flatMap((day, d) => hours.map((hour, h) => ({ day, hour, guests: Math.round((d + 2) * (10 - Math.abs(h - 3.4) * 1.9) * (0.7 + ((d * 5 + h * 3) % 7) / 12)) })));

export function HeatmapExample() {
  return <Heatmap data={data} row="day" column="hour" value="guests" title="Lunch is the rush, every day" subtitle="Guests by hour, last four weeks" cellHeight={34} />;
}
