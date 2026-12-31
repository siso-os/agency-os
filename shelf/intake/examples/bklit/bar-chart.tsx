"use client";
import { Bar } from "../charts/bar";
import { BarChart } from "../charts/bar-chart";
import { BarXAxis } from "../charts/bar-x-axis";
import { Grid } from "../charts/grid";
import { ChartTooltip } from "../charts/tooltip/chart-tooltip";
import { YAxis } from "../charts/y-axis";

const data = [["Mon", 34, 21], ["Tue", 41, 25], ["Wed", 38, 30], ["Thu", 52, 34], ["Fri", 74, 48], ["Sat", 91, 66], ["Sun", 63, 40]].map(([day, booked, walkIn]) => ({ day, booked, walkIn }));

export function BarChartExample() {
  return (
    <BarChart data={data} xDataKey="day" margin={{ top: 16, right: 8, bottom: 40, left: 40 }}>
      <Grid horizontal />
      <Bar dataKey="booked" fill="var(--chart-1)" lineCap={4} />
      <Bar dataKey="walkIn" fill="var(--chart-2)" lineCap={4} />
      <YAxis />
      <BarXAxis />
      <ChartTooltip rows={(p) => [{ color: "var(--chart-1)", label: "Booked", value: Number(p.booked) }, { color: "var(--chart-2)", label: "Walked in", value: Number(p.walkIn) }]} />
    </BarChart>
  );
}
