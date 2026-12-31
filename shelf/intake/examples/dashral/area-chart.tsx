"use client";
import { AreaChart } from "../dashral/area-chart";

const data = [["Mon", 32, 18], ["Tue", 35, 21], ["Wed", 41, 24], ["Thu", 48, 29], ["Fri", 63, 44], ["Sat", 71, 52], ["Sun", 58, 36]].map(([day, table, take]) => ({ day, table, take })) as { day: string; table: number; take: number }[];

export function AreaChartExample() {
  return <AreaChart data={data} index="day" series={[{ key: "table", label: "At a table" }, { key: "take", label: "Takeaway" }]} stacked aria-label="Orders by day" height={280} />;
}
