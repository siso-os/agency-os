"use client";
import { RadialAxis } from "../charts/radial-axis";
import { RadialBar } from "../charts/radial-bar";
import { RadialChart } from "../charts/radial-chart";

const data = [6, 4, 2, 1, 1, 3, 9, 18, 27, 31, 28, 34, 52, 61, 44, 30, 26, 38, 58, 72, 64, 41, 22, 11].map((orders, hour) => ({ hour: `${hour}:00`, orders }));

/** A day as a clock: how busy each hour is. */
export function RadialChartExample() {
  return (
    <RadialChart data={data} xDataKey="hour" series={[{ dataKey: "orders", label: "Orders", color: "var(--chart-1)" }]} maxWidth={380} className="mx-auto">
      <RadialBar cornerRadius={3} />
      <RadialAxis />
    </RadialChart>
  );
}
