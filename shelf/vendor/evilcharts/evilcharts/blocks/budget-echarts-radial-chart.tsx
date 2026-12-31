"use client";

import { EChartsRadialChart, type ChartConfig } from "../charts/echarts-radial-chart";
import { cn } from "../../lib/utils";

const chartData = [
  {
    name: "payroll",
    label: "Payroll",
    value: 46,
    amount: 920000,
    swatch: "bg-[var(--chart-2)]",
  },
  {
    name: "infrastructure",
    label: "Infrastructure",
    value: 21,
    amount: 420000,
    swatch: "bg-[var(--chart-1)]",
  },
  {
    name: "marketing",
    label: "Marketing",
    value: 14,
    amount: 280000,
    swatch: "bg-[var(--destructive)]",
  },
  {
    name: "tooling",
    label: "Tooling",
    value: 10,
    amount: 200000,
    swatch: "bg-[var(--chart-5)]",
  },
  {
    name: "support",
    label: "Support",
    value: 9,
    amount: 180000,
    swatch: "bg-[var(--chart-3)]",
  },
];

const chartConfig = {
  payroll: { label: "Payroll", colors: { light: ["var(--chart-2)"], dark: ["var(--chart-2)"] } },
  infrastructure: { label: "Infrastructure", colors: { light: ["var(--chart-1)"], dark: ["var(--chart-1)"] } },
  marketing: { label: "Marketing", colors: { light: ["var(--destructive)"], dark: ["var(--destructive)"] } },
  tooling: { label: "Tooling", colors: { light: ["var(--chart-5)"], dark: ["var(--chart-5)"] } },
  support: { label: "Support", colors: { light: ["var(--chart-3)"], dark: ["var(--chart-3)"] } },
} satisfies ChartConfig;

const TOTAL = chartData.reduce((sum, { amount }) => sum + amount, 0);

const money = (value: number) => value.toLocaleString("en-US");

export function EChartsBudgetRadialChart() {
  return (
    <div className="flex h-full w-full flex-col gap-6 p-4">
      <div className="flex items-baseline justify-between gap-4">
        <span className="text-foreground text-base font-medium tracking-tight sm:text-lg">
          Quarterly Spend
        </span>
        <span className="text-muted-foreground text-xs">${money(TOTAL)}</span>
      </div>

      <div className="grid shrink-0 grid-cols-5 gap-2">
        {chartData.map((row) => (
          <div key={row.name} className="flex flex-col items-center gap-1">
            <div className="aspect-square w-full max-w-14">
              <EChartsRadialChart
                data={[row]}
                config={chartConfig}
                nameKey="name"
                max={100}
                innerRadius="66%"
                outerRadius="100%"
                className="h-full w-full"
              >
                <EChartsRadialChart.RadialBar dataKey="value" barSize={8} cornerRadius={6} />
              </EChartsRadialChart>
            </div>
            <span className="text-muted-foreground w-full truncate text-center text-[10px] sm:text-[11px]">
              {row.label}
            </span>
          </div>
        ))}
      </div>

      <div className="flex min-h-0 flex-1 flex-col">
        {chartData.map(({ name, label, value, amount, swatch }) => (
          <div
            key={name}
            className="odd:bg-muted/30 flex flex-1 items-center gap-2 rounded-md px-3"
          >
            <span className={cn("size-2.5 shrink-0 rounded-[3px]", swatch)} />
            <span className="text-foreground text-xs font-medium tabular-nums">{value}%</span>
            <span className="text-muted-foreground truncate text-xs">{label}</span>
            <span className="text-foreground ml-auto text-xs font-medium">${money(amount)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
