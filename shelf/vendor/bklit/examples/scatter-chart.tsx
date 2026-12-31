"use client";
import { Grid } from "../charts/grid";
import { Scatter } from "../charts/scatter";
import { ScatterChart } from "../charts/scatter-chart";
import { ChartTooltip } from "../charts/tooltip/chart-tooltip";
import { XAxis } from "../charts/x-axis";
import { YAxis } from "../charts/y-axis";

const data = Array.from({ length: 42 }, (_, i) => ({ date: new Date(2026, 9, 1 + i), basket: Math.round(24 + 18 * Math.abs(Math.sin(i * 1.7)) + (i % 7 === 5 ? 22 : 0)) }));

export function ScatterChartExample() {
  return (
    <ScatterChart data={data} margin={{ top: 16, right: 12, bottom: 36, left: 48 }}>
      <Grid horizontal />
      <Scatter dataKey="basket" stroke="var(--chart-1)" />
      <YAxis formatValue={(v) => `£${v}`} />
      <XAxis />
      <ChartTooltip rows={(p) => [{ color: "var(--chart-1)", label: "Average basket", value: `£${p.basket}` }]} />
    </ScatterChart>
  );
}
