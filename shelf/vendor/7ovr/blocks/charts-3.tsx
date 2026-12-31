"use client"

import * as React from "react"
import { Area, AreaChart, Bar, BarChart, XAxis, YAxis } from "recharts"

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
  const [range, setRange] = React.useState<Range>("13 Weeks")
  const draw = useDrawIn()
  const syncId = React.useId()
  const { rows, prior } = PERIODS[range]
  const visitors = rows.reduce((total, row) => total + row.visitors, 0)
  const signups = rows.reduce((total, row) => total + row.signups, 0)
  const comparison = `the ${range.toLowerCase()} before`

  return (
    <section className="flex w-full justify-center bg-background px-4 py-12 text-foreground sm:px-6">
      <div className="w-full max-w-4xl">
        <header className="flex items-start justify-between gap-4 pb-6">
          <div>
            <h2 className="font-heading text-xl font-semibold tracking-tight">
              Traffic and Signups
            </h2>
            <p className="mt-1 text-sm text-pretty text-muted-foreground">
              <span className="font-semibold text-foreground lining-nums tabular-nums">
                {((signups / visitors) * 100).toFixed(1)}%
              </span>{" "}
              of visitors signed up on kielder.example
            </p>
          </div>
          <Picker
            label="Range"
            value={range}
            options={RANGES}
            onChange={setRange}
            className="w-32"
          />
        </header>

        <Strip
          label="Visitors"
          value={visitors}
          change={(visitors / prior.visitors - 1) * 100}
          comparison={comparison}
        >
          <ChartContainer config={chartConfig} className={cn(PLOT, "h-48")}>
            <AreaChart
              accessibilityLayer
              aria-label={`Visitors, last ${range.toLowerCase()}`}
              data={rows}
              syncId={syncId}
              margin={{ top: 12, right: 20, bottom: 0, left: 20 }}
            >
              <defs>
                <linearGradient
                  id="charts-3-visitors"
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <stop
                    offset="0%"
                    stopColor="var(--color-visitors)"
                    stopOpacity={0.3}
                  />
                  <stop
                    offset="100%"
                    stopColor="var(--color-visitors)"
                    stopOpacity={0}
                  />
                </linearGradient>
              </defs>
              <XAxis
                hide
                dataKey="label"
                scale="band"
                tick={{ fill: "var(--muted-foreground)" }}
              />
              <YAxis hide tick={{ fill: "var(--muted-foreground)" }} />
              <CountTooltip />
              <Area
                dataKey="visitors"
                type="monotone"
                stroke="var(--color-visitors)"
                strokeWidth={2.5}
                fill="url(#charts-3-visitors)"
                {...draw}
              />
            </AreaChart>
          </ChartContainer>
        </Strip>

        <Strip
          label="Signups"
          value={signups}
          change={(signups / prior.signups - 1) * 100}
          comparison={comparison}
        >
          <ChartContainer config={chartConfig} className={cn(PLOT, "h-32")}>
            <BarChart
              accessibilityLayer
              aria-label={`Signups, last ${range.toLowerCase()}`}
              data={rows}
              syncId={syncId}
              margin={{ top: 12, right: 20, bottom: 0, left: 20 }}
            >
              <XAxis
                dataKey="label"
                scale="band"
                tick={{ fill: "var(--muted-foreground)" }}
                tickLine={false}
                axisLine={{ stroke: "var(--border)" }}
                tickMargin={8}
                minTickGap={16}
                interval="equidistantPreserveStart"
              />
              <YAxis hide tick={{ fill: "var(--muted-foreground)" }} />
              <CountTooltip />
              <Bar
                dataKey="signups"
                fill="var(--color-signups)"
                radius={[3, 3, 0, 0]}
                maxBarSize={28}
                {...draw}
              />
            </BarChart>
          </ChartContainer>
        </Strip>
        <DataTable
          caption={`Visitors and signups, last ${range.toLowerCase()}`}
          columns={["Period", "Visitors", "Signups"]}
          rows={rows.map((row) => [
            row.label,
            count(row.visitors),
            count(row.signups),
          ])}
        />
      </div>
    </section>
  )
}

function Strip({
  label,
  value,
  change,
  comparison,
  children,
}: {
  label: string
  value: number
  change: number
  comparison: string
  children: React.ReactNode
}) {
  return (
    <div className="grid gap-x-8 border-t py-5 sm:grid-cols-[9rem_minmax(0,1fr)]">
      <div className="flex items-baseline justify-between gap-3 sm:flex-col sm:justify-start sm:gap-1">
        <h3 className="font-heading text-sm font-medium text-muted-foreground">
          {label}
        </h3>
        <p className="font-heading text-2xl font-semibold tracking-tight lining-nums tabular-nums max-sm:ml-auto sm:text-3xl">
          {count(value)}
        </p>
        <p className="text-sm">
          <Delta value={change} versus={comparison} />
        </p>
      </div>
      {children}
    </div>
  )
}

function CountTooltip() {
  return (
    <ChartTooltip
      isAnimationActive={false}
      cursor={{ stroke: "var(--border)", fill: "var(--muted)" }}
      content={
        <ChartTooltipContent
          formatter={(value, name) => (
            <TooltipRow
              label={chartConfig[name as keyof typeof chartConfig].label}
              value={count(Number(value))}
            />
          )}
        />
      }
    />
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

function useDrawIn() {
  const [drawn, setDrawn] = React.useState(false)
  return {
    isAnimationActive: drawn ? false : ("auto" as const),
    onAnimationEnd: () => setDrawn(true),
  }
}

function count(value: number) {
  return value.toLocaleString("en-US")
}

const PLOT =
  "aspect-auto w-full [&_.recharts-surface:focus-visible]:rounded-md [&_.recharts-surface:focus-visible]:outline-2 [&_.recharts-surface:focus-visible]:outline-ring [&_.recharts-surface:focus-visible]:outline-solid"

const RANGES = ["7 Days", "4 Weeks", "13 Weeks"] as const
type Range = (typeof RANGES)[number]
type Totals = { visitors: number; signups: number }

const WEEKS = [
  { label: "Aug 24", visitors: 21_400, signups: 1_610 },
  { label: "Aug 31", visitors: 22_100, signups: 1_690 },
  { label: "Sep 7", visitors: 21_800, signups: 1_640 },
  { label: "Sep 14", visitors: 23_300, signups: 1_780 },
  { label: "Sep 21", visitors: 23_900, signups: 1_830 },
  { label: "Sep 28", visitors: 24_800, signups: 1_910 },
  { label: "Oct 5", visitors: 25_600, signups: 1_990 },
  { label: "Oct 12", visitors: 25_100, signups: 1_940 },
  { label: "Oct 19", visitors: 26_700, signups: 2_080 },
  { label: "Oct 26", visitors: 27_900, signups: 2_190 },
  { label: "Nov 2", visitors: 28_400, signups: 2_240 },
  { label: "Nov 9", visitors: 34_700, signups: 2_760 },
  { label: "Nov 16", visitors: 36_400, signups: 2_777 },
]

const PERIODS: Record<
  Range,
  { rows: (Totals & { label: string })[]; prior: Totals }
> = {
  "7 Days": {
    rows: [
      { label: "Mon", visitors: 4_120, signups: 312 },
      { label: "Tue", visitors: 4_780, signups: 348 },
      { label: "Wed", visitors: 5_240, signups: 401 },
      { label: "Thu", visitors: 4_960, signups: 377 },
      { label: "Fri", visitors: 6_310, signups: 489 },
      { label: "Sat", visitors: 5_870, signups: 452 },
      { label: "Sun", visitors: 5_120, signups: 398 },
    ],
    prior: { visitors: 34_700, signups: 2_760 },
  },
  "4 Weeks": {
    rows: WEEKS.slice(-4),
    prior: { visitors: 102_200, signups: 7_920 },
  },
  "13 Weeks": {
    rows: WEEKS,
    prior: { visitors: 298_600, signups: 22_340 },
  },
}

const chartConfig = {
  visitors: { label: "Visitors", color: "var(--primary)" },
  signups: { label: "Signups", color: "var(--muted-foreground)" },
} satisfies ChartConfig
