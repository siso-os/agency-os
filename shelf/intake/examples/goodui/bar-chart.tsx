"use client";
import { BarChart } from "../goodui/bar-chart";

export function BarChartExample() {
  return <BarChart title="Orders by day" categories={["Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]} series={[{ key: "table", label: "At a table", data: [32, 35, 41, 48, 63, 71] }, { key: "take", label: "Takeaway", data: [18, 21, 24, 29, 44, 52] }]} mode="stacked" />;
}
