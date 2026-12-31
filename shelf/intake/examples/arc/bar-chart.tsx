"use client";
import { BarChart } from "../arc/bar-chart/bar-chart";

export function BarChartExample() {
  return (
    <BarChart label="Loaves sold" period="This week" unit="loaves" data={[["Mon", 32], ["Tue", 48], ["Wed", 27], ["Thu", 51], ["Fri", 74], ["Sat", 88], ["Sun", 40]].map(([day, value], i) => ({ key: `2026-12-${14 + i}`, label: `${day} ${14 + i} Dec`, axisLabel: String(day), value: Number(value) }))} />
  );
}
