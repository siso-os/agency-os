"use client";
import { Bar } from "../charts/bar";
import { BarChart } from "../charts/bar-chart";
import { BarXAxis } from "../charts/bar-x-axis";
import { Grid } from "../charts/grid";
import { ChartTooltip } from "../charts/tooltip/chart-tooltip";
import { waterfallData } from "../charts/waterfall";
import { YAxis } from "../charts/y-axis";

/* `waterfallData` works out where each bar starts and ends; a row with only `total` is a subtotal. */
const data = waterfallData([
  { label: "Takings", value: 420, total: true },
  { label: "Catering", value: 130 },
  { label: "Food", value: -180 },
  { label: "Wages", value: -140 },
  { label: "Rent", value: -60 },
  { label: "Before tax", total: true },
  { label: "Tax", value: -35 },
  { label: "Kept", total: true },
]);

export function WaterfallChartExample() {
  return (
    <BarChart data={data} xDataKey="label" margin={{ top: 8, right: 8, bottom: 40, left: 56 }}>
      <Grid horizontal />
      <Bar baseKey="waterfallStart" colorKey="waterfallColor" dataKey="waterfallEnd" lineCap={4} />
      <YAxis formatValue={(v) => `£${v}k`} />
      <BarXAxis />
      <ChartTooltip dotColor={(p) => String(p.waterfallColor)} rows={(p) => { const end = Number(p.waterfallEnd), total = p.waterfallKind === "total"; return [{ color: String(p.waterfallColor), label: total ? "Total" : "Change", value: `£${total ? end : end - Number(p.waterfallStart)}k` }]; }} />
    </BarChart>
  );
}
