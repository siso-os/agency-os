"use client";
import { BarChart } from "../ui/bar-chart";

export function BarChartExample() {
  return <BarChart label="Orders by day" labels={["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]} values={[42, 48, 57, 63, 91, 104, 78]} />;
}
