"use client"

import * as React from "react"
import {
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  XAxis,
  YAxis,
} from "recharts"

import {
  Card,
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
  const latest = VISITORS[VISITORS.length - 1]

  return (
    <section className="flex w-full justify-center bg-background px-4 py-12 text-foreground sm:px-6">
      <Card className="w-full max-w-2xl pb-3">
        <CardHeader>
          <CardDescription className="flex items-center gap-2">
            <HeppleLogo className="size-5 rounded-md" />
            hepple-tea.example
          </CardDescription>
          <CardTitle
            role="heading"
            aria-level={2}
            className="mt-2 font-heading text-2xl leading-tight font-semibold tracking-tight text-balance lining-nums sm:text-3xl"
          >
            {latest.visitors.toLocaleString("en-US")} visitors in November
          </CardTitle>
          <CardDescription>
            <Delta
              value={(latest.visitors / latest.prior - 1) * 100}
              versus="November 2025"
            />{" "}
            on the same month{" "}
            <span className="font-medium text-foreground">last year</span>
          </CardDescription>
        </CardHeader>
        <CardContent className="px-0">
          <ChartContainer config={chartConfig} className={cn(PLOT, "h-64")}>
            <LineChart
              accessibilityLayer
              aria-label="Visitors by month, this year and last year"
              data={VISITORS}
              margin={{ top: 16, right: 52, bottom: 0, left: 20 }}
            >
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="month"
                interval="equidistantPreserveStart"
                tick={{ fill: "var(--muted-foreground)" }}
                tickLine={false}
                axisLine={false}
                tickMargin={10}
              />
              <YAxis
                width={36}
                domain={[0, 15_000]}
                ticks={[0, 5_000, 10_000, 15_000]}
                tick={{ fill: "var(--muted-foreground)" }}
                tickLine={false}
                axisLine={false}
                tickFormatter={compact}
              />
              <ChartTooltip
                isAnimationActive={false}
                content={
                  <ChartTooltipContent
                    formatter={(value, name) => (
                      <TooltipRow
                        label={
                          chartConfig[name as keyof typeof chartConfig].label
                        }
                        value={Number(value).toLocaleString("en-US")}
                      />
                    )}
                  />
                }
              />
              <Line
                dataKey="prior"
                type="monotone"
                stroke="var(--color-prior)"
                strokeWidth={2}
                strokeDasharray="4 5"
                dot={false}
                {...draw}
              >
                <LabelList content={<YearLabel year="2025" muted />} />
              </Line>
              <Line
                dataKey="visitors"
                type="monotone"
                stroke="var(--color-visitors)"
                strokeWidth={3}
                dot={false}
                {...draw}
              >
                <LabelList content={<YearLabel year="2026" />} />
              </Line>
            </LineChart>
          </ChartContainer>
          <DataTable
            caption="Visitors by month"
            columns={["Month", "2026", "2025"]}
            rows={VISITORS.map((row) => [
              row.month,
              row.visitors.toLocaleString("en-US"),
              row.prior.toLocaleString("en-US"),
            ])}
          />
        </CardContent>
      </Card>
    </section>
  )
}

function YearLabel({
  x,
  y,
  index,
  year,
  muted = false,
}: {
  x?: number | string
  y?: number | string
  index?: number
  year: string
  muted?: boolean
}) {
  if (index !== VISITORS.length - 1) return null
  return (
    <text
      x={Number(x) + 10}
      y={Number(y) + 4}
      fontSize={12}
      className={cn(
        "lining-nums tabular-nums",
        muted ? "fill-muted-foreground" : "fill-foreground font-semibold"
      )}
    >
      {year}
    </text>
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
    maximumFractionDigits: 1,
  })
}

function useDrawIn() {
  const [drawn, setDrawn] = React.useState(false)
  return {
    isAnimationActive: drawn ? false : ("auto" as const),
    onAnimationEnd: () => setDrawn(true),
  }
}

const PLOT =
  "aspect-auto w-full [&_.recharts-surface:focus-visible]:rounded-md [&_.recharts-surface:focus-visible]:outline-2 [&_.recharts-surface:focus-visible]:outline-ring [&_.recharts-surface:focus-visible]:outline-solid"

const VISITORS = [
  { month: "Jan", visitors: 5_100, prior: 3_900 },
  { month: "Feb", visitors: 4_800, prior: 4_200 },
  { month: "Mar", visitors: 6_300, prior: 4_100 },
  { month: "Apr", visitors: 7_200, prior: 4_700 },
  { month: "May", visitors: 6_900, prior: 5_300 },
  { month: "Jun", visitors: 8_400, prior: 5_100 },
  { month: "Jul", visitors: 9_100, prior: 5_800 },
  { month: "Aug", visitors: 8_700, prior: 6_400 },
  { month: "Sep", visitors: 10_200, prior: 6_900 },
  { month: "Oct", visitors: 11_300, prior: 7_300 },
  { month: "Nov", visitors: 12_600, prior: 8_100 },
]

const chartConfig = {
  visitors: { label: "2026", color: "var(--primary)" },
  prior: { label: "2025", color: "var(--muted-foreground)" },
} satisfies ChartConfig

function HeppleLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <defs>
        <linearGradient id="charts-4-hepple-logo" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#A8A83A" />
          <stop offset="1" stopColor="#5E5E12" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" fill="url(#charts-4-hepple-logo)" />
      <path fill="#fff" d="M10.5 17.5h16v4.5a8 8 0 0 1-16 0Z" />
      <path
        fill="none"
        stroke="#fff"
        strokeWidth="2.25"
        strokeLinecap="round"
        d="M26.5 19h1.25a3 3 0 0 1 0 6H25.5M15 14c0-1.6 1.6-1.6 1.6-3.4M20.5 14c0-1.6 1.6-1.6 1.6-3.4"
      />
    </svg>
  )
}
