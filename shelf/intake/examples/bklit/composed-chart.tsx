"use client";
import { ComposedChart } from "../charts/composed-chart";
import { Grid } from "../charts/grid";
import { Line } from "../charts/line";
import { SeriesBar } from "../charts/series-bar";
import { ChartTooltip } from "../charts/tooltip/chart-tooltip";
import { XAxis } from "../charts/x-axis";
import { YAxis } from "../charts/y-axis";

const data = [18, 24, 21, 30, 37, 45, 33, 26, 29, 35, 41, 48].map((jobs, i) => ({ date: new Date(2026, i, 1), jobs, target: 20 + i * 2 }));

export function ComposedChartExample() {
  return (
    <ComposedChart data={data} margin={{ top: 16, right: 12, bottom: 36, left: 40 }} maxBarSize={22}>
      <Grid horizontal />
      <SeriesBar dataKey="jobs" fill="var(--chart-1)" radius={4} />
      <Line dataKey="target" stroke="var(--chart-4)" strokeWidth={2} />
      <YAxis />
      <XAxis />
      <ChartTooltip rows={(p) => [{ color: "var(--chart-1)", label: "Jobs done", value: Number(p.jobs) }, { color: "var(--chart-4)", label: "Target", value: Number(p.target) }]} />
    </ComposedChart>
  );
}
