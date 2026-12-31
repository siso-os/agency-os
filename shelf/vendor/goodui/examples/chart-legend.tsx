"use client";
import { ChartLegend } from "../goodui/chart-legend";

export function ChartLegendExample() {
  return <ChartLegend items={[{ key: "table", label: "At a table", color: "var(--chart-1)", value: "290" }, { key: "take", label: "Takeaway", color: "var(--chart-2)", value: "188" }, { key: "goal", label: "Goal", color: "var(--chart-3)", shape: "dashed", value: "500" }]} />;
}
