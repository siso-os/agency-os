"use client";

import { EChartsPieChart, type ChartConfig } from "../charts/echarts-pie-chart";
import { cn } from "../../lib/utils";
import { useState } from "react";

const SERIES = [
  { key: "skyline", label: "Skyline", value: 27, swatch: "bg-[var(--foreground)]" },
  { key: "datawell", label: "Datawell", value: 21, swatch: "bg-[color-mix(in_oklab,var(--foreground)_88%,var(--background))]" },
  { key: "cloudpeak", label: "Cloudpeak", value: 13, swatch: "bg-[color-mix(in_oklab,var(--foreground)_76%,var(--background))]" },
  { key: "taskbridge", label: "Taskbridge", value: 21, swatch: "bg-[color-mix(in_oklab,var(--foreground)_64%,var(--background))]" },
  { key: "insightloop", label: "Insightloop", value: 6, swatch: "bg-[color-mix(in_oklab,var(--foreground)_52%,var(--background))]" },
  {
    key: "streamforge",
    label: "Streamforge",
    value: 12,
    swatch: "bg-[color-mix(in_oklab,var(--foreground)_40%,var(--background))]",
  },
] as const;

const chartData = [...SERIES].reverse().map(({ key, value }) => ({
  product: key,
  value,
  share: `${value}%`,
}));

const chartConfig = {
  skyline: { label: "Skyline", colors: { light: ["var(--foreground)"], dark: ["var(--foreground)"] } },
  datawell: { label: "Datawell", colors: { light: ["color-mix(in oklab, var(--foreground) 88%, var(--background))"], dark: ["color-mix(in oklab, var(--foreground) 88%, var(--background))"] } },
  cloudpeak: { label: "Cloudpeak", colors: { light: ["color-mix(in oklab, var(--foreground) 76%, var(--background))"], dark: ["color-mix(in oklab, var(--foreground) 76%, var(--background))"] } },
  taskbridge: { label: "Taskbridge", colors: { light: ["color-mix(in oklab, var(--foreground) 64%, var(--background))"], dark: ["color-mix(in oklab, var(--foreground) 64%, var(--background))"] } },
  insightloop: { label: "Insightloop", colors: { light: ["color-mix(in oklab, var(--foreground) 52%, var(--background))"], dark: ["color-mix(in oklab, var(--foreground) 52%, var(--background))"] } },
  streamforge: { label: "Streamforge", colors: { light: ["color-mix(in oklab, var(--foreground) 40%, var(--background))"], dark: ["color-mix(in oklab, var(--foreground) 40%, var(--background))"] } },
} satisfies ChartConfig;

const TOTAL = SERIES.reduce((sum, { value }) => sum + value, 0);

export function EChartsMarketSharePieChart() {
  const [selected, setSelected] = useState<string | null>(null);

  return (
    <div className="@container flex h-full w-full flex-col p-4">
      <div className="relative min-h-0 w-full flex-1">
        <EChartsPieChart
          data={chartData}
          config={chartConfig}
          dataKey="value"
          nameKey="product"
          className="h-full w-full"
          selectedSector={selected}
          onSelectionChange={(selection) => setSelected(selection?.dataKey ?? null)}
        >
          <EChartsPieChart.Tooltip />
          <EChartsPieChart.Pie
            isClickable
            innerRadius="52%"
            outerRadius="94%"
            paddingAngle={3}
            startAngle={90}
            endAngle={-270}
          >
            <EChartsPieChart.Label dataKey="share" />
          </EChartsPieChart.Pie>
        </EChartsPieChart>

        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-0.5">
          <span className="text-foreground text-xl font-semibold tracking-tight @xl:text-3xl">
            ${TOTAL}B
          </span>
          <span className="text-muted-foreground text-[10px] @xl:text-xs">Ecosystem value</span>
        </div>
      </div>

      <div className="border-border mt-3 grid grid-flow-col grid-cols-2 grid-rows-3 gap-x-6 gap-y-1.5 border-t pt-3">
        {SERIES.map(({ key, label, value, swatch }) => (
          <button
            key={key}
            type="button"
            aria-pressed={selected === key}
            onClick={() => setSelected((prev) => (prev === key ? null : key))}
            className={cn(
              "flex cursor-pointer items-center gap-2 text-left text-xs transition-opacity",
              selected !== null && selected !== key && "opacity-40",
            )}
          >
            <span className={cn("size-3 shrink-0 rounded-[3px]", swatch)} />
            <span className="text-foreground font-medium">{label}</span>
            <span className="text-muted-foreground">${value}B</span>
            <span className="text-muted-foreground">({value}%)</span>
          </button>
        ))}
      </div>
    </div>
  );
}
