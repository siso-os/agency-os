"use client";
import { Area } from "../charts/area";
import { AreaChart } from "../charts/area-chart";
import { Grid } from "../charts/grid";
import { ChartTooltip } from "../charts/tooltip/chart-tooltip";
import { XAxis } from "../charts/x-axis";
import { YAxis } from "../charts/y-axis";

const data = [22, 31, 28, 40, 52, 61, 47, 38, 44, 41, 55, 63, 72, 58].map((online, i) => ({ date: new Date(2026, 10, 2 + i), online, shop: 30 + ((i * 7) % 19) }));

export function AreaChartExample() {
  return (
    <AreaChart data={data} margin={{ top: 16, right: 12, bottom: 36, left: 40 }} stacked>
      <Grid horizontal />
      <Area dataKey="shop" fill="var(--chart-2)" stroke="var(--chart-2)" fillOpacity={0.3} />
      <Area dataKey="online" fill="var(--chart-1)" stroke="var(--chart-1)" fillOpacity={0.35} />
      <YAxis />
      <XAxis />
      <ChartTooltip rows={(p) => [{ color: "var(--chart-1)", label: "Online", value: `${p.online} orders` }, { color: "var(--chart-2)", label: "In the shop", value: `${p.shop} orders` }]} />
    </AreaChart>
  );
}
