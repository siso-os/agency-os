"use client";
import { Heatmap } from "../goodui/heatmap";

const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], hours = ["9", "10", "11", "12", "13", "14", "15", "16", "17"];
const values = days.map((_, d) => hours.map((__, h) => Math.round((d + 2) * (10 - Math.abs(h - 3.4) * 1.9))));

export function HeatmapExample() {
  return <Heatmap mode="matrix" title="Guests by hour" rows={days} columns={hours} values={values} cellSize={30} />;
}
