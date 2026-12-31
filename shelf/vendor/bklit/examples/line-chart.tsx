"use client";
import { Grid } from "../charts/grid";
import { Line } from "../charts/line";
import { LineChart } from "../charts/line-chart";
import { ChartTooltip } from "../charts/tooltip/chart-tooltip";
import { XAxis } from "../charts/x-axis";
import { YAxis } from "../charts/y-axis";

const data = [812, 934, 871, 1040, 1385, 1610, 1192, 846, 958, 902, 1105, 1442, 1688, 1230].map((sales, i) => ({ date: new Date(2026, 10, 2 + i), sales, last: Math.round(sales * (0.82 + (i % 4) * 0.05)) }));

export function LineChartExample() {
  return (
    <LineChart data={data} margin={{ top: 16, right: 12, bottom: 36, left: 52 }}>
      <Grid horizontal />
      <Line dataKey="sales" stroke="var(--chart-1)" showMarkers />
      <Line dataKey="last" stroke="var(--chart-5)" strokeDasharray="4 4" />
      <YAxis formatValue={(v) => `£${v}`} />
      <XAxis />
      <ChartTooltip rows={(p) => [{ color: "var(--chart-1)", label: "This fortnight", value: `£${p.sales}` }, { color: "var(--chart-5)", label: "The one before", value: `£${p.last}` }]} />
    </LineChart>
  );
}
