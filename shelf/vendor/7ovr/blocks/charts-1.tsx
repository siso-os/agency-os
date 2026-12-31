"use client"

import * as React from "react"
import {
  Bar,
  BarChart,
  type BarShapeProps,
  LabelList,
  Rectangle,
  XAxis,
} from "recharts"

import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "../ui/chart"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../ui/select"
import { cn } from "../lib/utils"

export default function ChartsBlock() {
  const [year, setYear] = React.useState<Year>("2025")
  const draw = useDrawIn()
  const prior = String(Number(year) - 1)
  const months = REVENUE[year]
  const total = sum(months)
  const best = Math.max(...months)
  const data = MONTHS.map((month, index) => ({
    month,
    revenue: months[index],
    prior: REVENUE[prior][index],
    isBest: months[index] === best,
  }))

  return (
    <section className="flex w-full justify-center bg-background px-4 py-12 text-foreground sm:px-6">
      <div className="w-full max-w-3xl">
        <header className="flex items-center justify-between gap-4 border-b pb-5">
          <div className="flex min-w-0 items-center gap-3">
            <NethertonLogo className="size-9 shrink-0 rounded-lg" />
            <div className="min-w-0">
              <p className="text-sm text-muted-foreground">Netherton Print</p>
              <h2 className="font-heading text-lg font-semibold tracking-tight">
                Annual Revenue
              </h2>
            </div>
          </div>
          <Picker
            label="Fiscal year"
            value={year}
            options={YEARS}
            onChange={setYear}
            className="w-24"
          />
        </header>

        <div className="flex flex-col justify-between gap-x-8 gap-y-2 sm:flex-row sm:flex-wrap sm:items-end pt-6">
          <p className="font-heading text-4xl font-semibold tracking-tight lining-nums tabular-nums sm:text-5xl">
            {money(total)}
          </p>
          <p className="text-sm text-muted-foreground">
            <Delta
              value={(total / sum(REVENUE[prior]) - 1) * 100}
              versus={prior}
            />{" "}
            on {prior}, led by{" "}
            <span className="font-semibold text-foreground">
              {MONTHS[months.indexOf(best)]}
            </span>
          </p>
        </div>

        <ChartContainer
          config={chartConfig}
          className={cn(
            PLOT,
            "mt-6 h-64 max-sm:[&_.recharts-label-list]:hidden"
          )}
        >
          <BarChart
            accessibilityLayer
            aria-label={`Revenue by month in ${year}, ${money(total)} in total`}
            data={data}
            barCategoryGap="16%"
            margin={{ top: 22, right: 0, bottom: 0, left: 0 }}
          >
            <XAxis
              dataKey="month"
              interval={0}
              tick={{ fill: "var(--muted-foreground)" }}
              tickLine={false}
              axisLine={{ stroke: "var(--border)" }}
              tickMargin={10}
            />
            <ChartTooltip
              isAnimationActive={false}
              cursor={{ fill: "var(--muted)", fillOpacity: 0.6 }}
              content={
                <ChartTooltipContent
                  formatter={(value, _, item) => (
                    <>
                      <TooltipRow label={year} value={money(Number(value))} />
                      <TooltipRow
                        label={prior}
                        value={money(item.payload.prior)}
                      />
                    </>
                  )}
                />
              }
            />
            <Bar dataKey="revenue" shape={RevenueBar} {...draw}>
              <LabelList
                dataKey="revenue"
                position="top"
                offset={8}
                className="fill-muted-foreground lining-nums tabular-nums"
                fontSize={12}
                formatter={(value) => `$${compact(Number(value))}`}
              />
            </Bar>
          </BarChart>
        </ChartContainer>

        <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
          <span className="flex items-center gap-2">
            <span className="size-2.5 rounded-sm bg-primary" />
            Best Month
          </span>
          <span className="flex items-center gap-2">
            <span className="w-4 border-t-2 border-dashed border-foreground" />
            Same Month in {prior}
          </span>
        </div>
        <DataTable
          caption={`Monthly revenue, ${year} and ${prior}`}
          columns={["Month", year, prior]}
          rows={data.map((row) => [
            row.month,
            money(row.revenue),
            money(row.prior),
          ])}
        />
      </div>
    </section>
  )
}

function RevenueBar({ x, y, width, height, payload }: BarShapeProps) {
  const { revenue, prior, isBest } = payload as {
    revenue: number
    prior: number
    isBest: boolean
  }
  const priorY = y + height - (height * prior) / revenue
  return (
    <g>
      <Rectangle
        x={x}
        y={y}
        width={width}
        height={height}
        radius={[4, 4, 0, 0]}
        fill="var(--color-revenue)"
        fillOpacity={isBest ? 1 : 0.4}
      />
      <line
        x1={x}
        x2={x + width}
        y1={priorY}
        y2={priorY}
        stroke={isBest ? "var(--background)" : "var(--foreground)"}
        strokeWidth={2}
        strokeDasharray="4 3"
      />
    </g>
  )
}

function Picker<Option extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: {
  label: string
  value: Option
  options: readonly Option[]
  onChange: (value: Option) => void
  className?: string
}) {
  return (
    <Select
      items={options.map((option) => ({ value: option, label: option }))}
      value={value}
      onValueChange={(next) => {
        if (next) onChange(next as Option)
      }}
    >
      <SelectTrigger
        aria-label={label}
        className={cn("shrink-0 lining-nums tabular-nums", className)}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        {options.map((option) => (
          <SelectItem key={option} value={option}>
            {option}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

function Delta({
  value,
  versus,
  unit = "%",
  digits = 1,
  goodWhenDown = false,
}: {
  value: number
  versus: string
  unit?: string
  digits?: number
  goodWhenDown?: boolean
}) {
  const good = goodWhenDown ? value <= 0 : value >= 0
  return (
    <span
      className={cn(
        "font-medium whitespace-nowrap lining-nums tabular-nums",
        good ? "text-success" : "text-destructive"
      )}
    >
      {value < 0 ? "−" : "+"}
      {Math.abs(value).toFixed(digits)}
      {unit}
      <span className="sr-only"> versus {versus}</span>
    </span>
  )
}

function TooltipRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex w-full justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium lining-nums tabular-nums">{value}</span>
    </div>
  )
}

function DataTable({
  caption,
  columns,
  rows,
}: {
  caption: string
  columns: string[]
  rows: string[][]
}) {
  return (
    <div className="sr-only">
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column} scope="col">
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map(([heading, ...cells]) => (
            <tr key={heading}>
              <th scope="row">{heading}</th>
              {cells.map((cell, index) => (
                <td key={columns[index + 1]}>{cell}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function compact(value: number) {
  return value.toLocaleString("en-US", {
    notation: "compact",
  })
}

function useDrawIn() {
  const [drawn, setDrawn] = React.useState(false)
  return {
    isAnimationActive: drawn ? false : ("auto" as const),
    onAnimationEnd: () => setDrawn(true),
  }
}

function sum(values: number[]) {
  return values.reduce((total, value) => total + value, 0)
}

function money(value: number) {
  return `$${value.toLocaleString("en-US")}`
}

const PLOT =
  "aspect-auto w-full [&_.recharts-surface:focus-visible]:rounded-md [&_.recharts-surface:focus-visible]:outline-2 [&_.recharts-surface:focus-visible]:outline-ring [&_.recharts-surface:focus-visible]:outline-solid"

const YEARS = ["2025", "2024", "2023"] as const
type Year = (typeof YEARS)[number]

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
]

const REVENUE: Record<string, number[]> = {
  "2025": [
    62_000, 71_300, 66_700, 82_200, 78_900, 96_400, 83_600, 107_500, 98_100,
    121_300, 113_800, 139_600,
  ],
  "2024": [
    48_400, 53_100, 59_800, 56_500, 64_200, 71_900, 68_700, 77_300, 81_800,
    79_400, 88_100, 102_500,
  ],
  "2023": [
    34_200, 37_800, 36_500, 41_300, 44_900, 42_600, 49_400, 51_200, 48_800,
    55_500, 59_100, 67_300,
  ],
  "2022": [
    25_100, 27_400, 28_900, 27_200, 31_600, 33_800, 32_500, 36_900, 38_200,
    37_400, 41_700, 46_800,
  ],
}

const chartConfig = {
  revenue: { label: "Revenue", color: "var(--primary)" },
} satisfies ChartConfig

function NethertonLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <defs>
        <linearGradient
          id="charts-1-netherton-logo"
          x1="0"
          y1="0"
          x2="0"
          y2="1"
        >
          <stop offset="0" stopColor="#F472B6" />
          <stop offset="1" stopColor="#BE185D" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" fill="url(#charts-1-netherton-logo)" />
      <circle
        cx="20"
        cy="20"
        r="6.5"
        fill="none"
        stroke="#fff"
        strokeWidth="2.5"
      />
      <circle cx="20" cy="20" r="2.25" fill="#fff" />
      <path
        stroke="#fff"
        strokeWidth="2.5"
        strokeLinecap="round"
        d="M20 9v4M20 27v4M9 20h4M27 20h4"
      />
    </svg>
  )
}
