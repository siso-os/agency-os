"use client"

import * as React from "react"
import { Area, ComposedChart, XAxis, YAxis } from "recharts"

import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../ui/card"
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "../ui/chart"
import { cn } from "../lib/utils"

export default function ChartsBlock() {
  const draw = useDrawIn()
  const first = MONTHS[0]
  const latest = MONTHS[MONTHS.length - 1]

  return (
    <section className="flex w-full justify-center bg-background px-4 py-12 text-foreground sm:px-6">
      <Card className="w-full max-w-3xl gap-0 pb-0">
        <CardHeader>
          <CardTitle
            role="heading"
            aria-level={2}
            className="flex items-center gap-2 font-heading"
          >
            <RidsdaleLogo className="size-6 rounded-md" />
            Active Users
          </CardTitle>
          <CardDescription>
            People who opened Ridsdale each month
          </CardDescription>
          <CardAction className="text-right">
            <p className="font-heading text-2xl font-semibold tracking-tight lining-nums tabular-nums">
              {latest.users.toLocaleString("en-US")}
            </p>
            <p className="text-sm text-muted-foreground">
              <Delta
                value={percentChange(latest.users, first.users)}
                versus="January"
              />{" "}
              since Jan
            </p>
          </CardAction>
        </CardHeader>

        <CardContent className="relative mt-6 px-0">
          <div
            aria-hidden="true"
            className="absolute inset-0 grid grid-cols-4 divide-x border-t"
          >
            {QUARTERS.map((quarter) => (
              <span key={quarter.name} />
            ))}
          </div>
          <ChartContainer
            config={chartConfig}
            className={cn(PLOT, "relative h-60")}
          >
            <ComposedChart
              accessibilityLayer
              aria-label="Active users by month"
              data={MONTHS}
              margin={{ top: 24, right: 0, bottom: 8, left: 0 }}
            >
              <defs>
                <linearGradient id="charts-2-users" x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor="var(--color-users)"
                    stopOpacity={0.3}
                  />
                  <stop
                    offset="100%"
                    stopColor="var(--color-users)"
                    stopOpacity={0}
                  />
                </linearGradient>
              </defs>
              <XAxis
                dataKey="month"
                scale="band"
                interval={0}
                tick={{ fill: "var(--muted-foreground)" }}
                tickLine={false}
                axisLine={false}
                tickMargin={8}
              />
              <YAxis
                hide
                domain={[0, 36_000]}
                tick={{ fill: "var(--muted-foreground)" }}
              />
              <ChartTooltip
                isAnimationActive={false}
                content={
                  <ChartTooltipContent
                    formatter={(value) => (
                      <TooltipRow
                        label="Active Users"
                        value={Number(value).toLocaleString("en-US")}
                      />
                    )}
                  />
                }
              />
              <Area
                type="monotone"
                dataKey="users"
                stroke="var(--color-users)"
                strokeWidth={2.5}
                fill="url(#charts-2-users)"
                {...draw}
              />
            </ComposedChart>
          </ChartContainer>
          <dl className="relative grid grid-cols-4 border-t text-sm">
            {QUARTERS.map((quarter) => (
              <div key={quarter.name} className="min-w-0 px-2.5 py-4 sm:px-5">
                <dt className="text-muted-foreground">
                  {quarter.name}
                  <span className="max-sm:sr-only"> Average</span>
                </dt>
                <dd className="mt-1 font-heading text-lg font-semibold tracking-tight lining-nums tabular-nums sm:text-xl">
                  {compact(quarter.average)}
                </dd>
                <dd className="mt-0.5">
                  <Delta value={quarter.change} versus="the quarter before" />
                </dd>
              </div>
            ))}
          </dl>
          <DataTable
            caption="Active users by month"
            columns={["Month", "Active Users"]}
            rows={MONTHS.map((row) => [
              row.month,
              row.users.toLocaleString("en-US"),
            ])}
          />
        </CardContent>
      </Card>
    </section>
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

function useDrawIn() {
  const [drawn, setDrawn] = React.useState(false)
  return {
    isAnimationActive: drawn ? false : ("auto" as const),
    onAnimationEnd: () => setDrawn(true),
  }
}

function percentChange(value: number, base: number) {
  return (value / base - 1) * 100
}

function compact(value: number) {
  return value.toLocaleString("en-US", {
    notation: "compact",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })
}

const PLOT =
  "aspect-auto w-full [&_.recharts-surface:focus-visible]:rounded-md [&_.recharts-surface:focus-visible]:outline-2 [&_.recharts-surface:focus-visible]:outline-ring [&_.recharts-surface:focus-visible]:outline-solid"

const PRIOR_QUARTER_AVERAGE = 11_020

const MONTHS = [
  { month: "Jan", users: 11_240 },
  { month: "Feb", users: 13_870 },
  { month: "Mar", users: 12_580 },
  { month: "Apr", users: 16_340 },
  { month: "May", users: 19_120 },
  { month: "Jun", users: 22_490 },
  { month: "Jul", users: 20_870 },
  { month: "Aug", users: 25_630 },
  { month: "Sep", users: 28_140 },
  { month: "Oct", users: 31_760 },
  { month: "Nov", users: 29_980 },
  { month: "Dec", users: 35_210 },
]

const AVERAGES = [0, 3, 6, 9].map(
  (start) =>
    MONTHS.slice(start, start + 3).reduce((sum, row) => sum + row.users, 0) / 3
)

const QUARTERS = AVERAGES.map((average, index) => ({
  name: `Q${index + 1}`,
  average,
  change: percentChange(
    average,
    index === 0 ? PRIOR_QUARTER_AVERAGE : AVERAGES[index - 1]
  ),
}))

const chartConfig = {
  users: { label: "Active Users", color: "var(--primary)" },
} satisfies ChartConfig

function RidsdaleLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <defs>
        <linearGradient id="charts-2-ridsdale-logo" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#22B8CF" />
          <stop offset="1" stopColor="#155E75" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" fill="url(#charts-2-ridsdale-logo)" />
      <circle cx="16" cy="20" r="6" fill="none" stroke="#fff" strokeWidth="3" />
      <circle cx="24" cy="20" r="6" fill="none" stroke="#fff" strokeWidth="3" />
    </svg>
  )
}
