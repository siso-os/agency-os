"use client";
import { StackedBarChart } from "../charts/stacked-bar-chart";

const data = ([["Mon", 32, 18, 9], ["Tue", 35, 21, 8], ["Wed", 41, 24, 12], ["Thu", 48, 29, 15], ["Fri", 63, 44, 22], ["Sat", 71, 52, 31]] as const).map(([day, table, take, bring]) => ({ day, table, take, bring }));

export function StackedBarChartExample() {
  return <StackedBarChart data={data} x="day" series={[{ key: "table", label: "At a table" }, { key: "take", label: "Takeaway" }, { key: "bring", label: "Delivery" }]} title="Friday and Saturday carry delivery" subtitle="Orders by day" height={300} />;
}
