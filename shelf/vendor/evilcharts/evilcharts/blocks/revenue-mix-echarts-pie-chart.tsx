"use client";

import { EChartsPieChart, type ChartConfig } from "../charts/echarts-pie-chart";
import { cn } from "../../lib/utils";

const chartData = [
  {
    channel: "direct",
    label: "Direct",
    value: 52400,
    swatch: "bg-[var(--chart-4)]",
  },
  {
    channel: "marketplace",
    label: "Marketplace",
    value: 38900,
    swatch: "bg-[var(--chart-1)]",
  },
  {
    channel: "wholesale",
    label: "Wholesale",
    value: 24150,
    swatch: "bg-[var(--chart-3)]",
  },
  {
    channel: "affiliate",
    label: "Affiliate",
    value: 16300,
    swatch: "bg-[var(--success)]",
  },
];

const chartConfig = {
  direct: {
    label: "Direct",
    colors: { light: ["var(--chart-4)", "color-mix(in oklab, var(--chart-4) 72%, var(--background))"], dark: ["var(--chart-4)", "color-mix(in oklab, var(--chart-4) 72%, var(--background))"] },
  },
  marketplace: {
    label: "Marketplace",
    colors: { light: ["var(--chart-1)", "color-mix(in oklab, var(--chart-1) 72%, var(--background))"], dark: ["var(--chart-1)", "color-mix(in oklab, var(--chart-1) 72%, var(--background))"] },
  },
  wholesale: {
    label: "Wholesale",
    colors: { light: ["var(--chart-3)", "color-mix(in oklab, var(--chart-3) 72%, var(--background))"], dark: ["var(--chart-3)", "color-mix(in oklab, var(--chart-3) 72%, var(--background))"] },
  },
  affiliate: {
    label: "Affiliate",
    colors: { light: ["var(--success)", "color-mix(in oklab, var(--success) 72%, var(--background))"], dark: ["var(--success)", "color-mix(in oklab, var(--success) 72%, var(--background))"] },
  },
} satisfies ChartConfig;

const ORDERS = 1284;

const money = (value: number) => value.toLocaleString("en-US");

export function EChartsRevenueMixPieChart() {
  return (
    <div className="flex h-full w-full items-center gap-3 p-4 sm:gap-6">
      <div className="relative aspect-square w-[40%] max-w-72 shrink-0">
        <EChartsPieChart
          data={chartData}
          config={chartConfig}
          dataKey="value"
          nameKey="channel"
          className="h-full w-full"
        >
          <EChartsPieChart.Tooltip />
          <EChartsPieChart.Pie
            innerRadius="62%"
            outerRadius="92%"
            paddingAngle={6}
            cornerRadius={12}
            startAngle={90}
            endAngle={-270}
          />
        </EChartsPieChart>

        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <div className="border-border flex aspect-square w-[56%] flex-col items-center justify-center rounded-full border border-dashed">
            <span className="text-foreground text-lg leading-none font-semibold tracking-tight sm:text-2xl">
              {money(ORDERS)}
            </span>
            <span className="text-muted-foreground mt-1 text-[10px] sm:text-xs">Total orders</span>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 min-w-0 flex-1 flex-col justify-center">
        {chartData.map(({ channel, label, value, swatch }) => (
          <div key={channel} className="flex items-center gap-2 py-1.5 sm:py-2">
            <span className={cn("size-2.5 shrink-0 rounded-[3px]", swatch)} />
            <span className="text-muted-foreground truncate text-xs">{label}</span>
            <span className="text-foreground ml-auto text-xs font-semibold">${money(value)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
