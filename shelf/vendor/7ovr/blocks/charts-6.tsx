"use client"

import * as React from "react"
import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from "recharts"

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
  const [range, setRange] = React.useState<Range>("8 Weeks")
  const draw = useDrawIn()
  const length = Number.parseInt(range)
  const weeks = WEEKS.slice(-length)
  const total = requests(weeks)
  const before = requests(WEEKS.slice(-2 * length, -length))

  return (
    <section className="flex w-full justify-center bg-background px-4 py-12 text-foreground sm:px-6">
      <div className="w-full max-w-3xl">
        <header className="flex items-start justify-between gap-4">
          <div>
            <h2 className="flex items-center gap-2 font-heading text-lg font-semibold tracking-tight">
              <BellinghamLogo className="size-6 rounded-md" />
              Requests by Channel
            </h2>
            <p className="mt-2 text-sm text-pretty text-muted-foreground">
              <span className="font-semibold text-foreground lining-nums tabular-nums">
                {total.toLocaleString("en-US")} requests
              </span>
              ,{" "}
              <Delta
                value={(total / before - 1) * 100}
                versus={`the ${range.toLowerCase()} before`}
              />{" "}
              on the {range.toLowerCase()} before
            </p>
          </div>
          <Picker
            label="Range"
            value={range}
            options={RANGES}
            onChange={setRange}
            className="w-28"
          />
        </header>

        <ChartContainer config={chartConfig} className={cn(PLOT, "mt-6 h-72")}>
          <BarChart
            accessibilityLayer
            aria-label={`Weekly requests by channel, last ${range.toLowerCase()}`}
            data={weeks}
            barCategoryGap="18%"
            margin={{ top: 8, right: 52, bottom: 0, left: 0 }}
          >
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="week"
              tick={{ fill: "var(--muted-foreground)" }}
              tickLine={false}
              axisLine={false}
              tickMargin={10}
              minTickGap={12}
              interval="equidistantPreserveStart"
            />
            <YAxis
              width={32}
              domain={[0, 120]}
              ticks={[0, 40, 80, 120]}
              tick={{ fill: "var(--muted-foreground)" }}
              tickLine={false}
              axisLine={false}
            />
            <ChartTooltip
              isAnimationActive={false}
              cursor={{ fill: "var(--muted)", fillOpacity: 0.6 }}
              content={
                <ChartTooltipContent
                  labelFormatter={(week) => `Week of ${week}`}
                />
              }
            />
            {CHANNELS.map((channel, index) => (
              <Bar
                key={channel}
                dataKey={channel}
                stackId="requests"
                fill={`var(--color-${channel})`}
                stroke="var(--background)"
                strokeWidth={2}
                radius={index === CHANNELS.length - 1 ? [5, 5, 0, 0] : 0}
                {...draw}
              >
                <LabelList
                  content={
                    <ChannelLabel
                      label={chartConfig[channel].label}
                      last={length - 1}
                    />
                  }
                />
              </Bar>
            ))}
          </BarChart>
        </ChartContainer>

        <dl className="mt-6 grid grid-cols-3 divide-x border-y text-sm">
          {CHANNELS.map((channel) => {
            const value = weeks.reduce((sum, week) => sum + week[channel], 0)
            return (
              <div key={channel} className="px-3 py-4 first:pl-0 sm:px-6">
                <dt className="flex items-center gap-2 text-muted-foreground">
                  <span
                    aria-hidden="true"
                    className={cn("size-2.5 rounded-sm", SWATCHES[channel])}
                  />
                  {chartConfig[channel].label}
                </dt>
                <dd className="mt-1 flex flex-wrap items-baseline gap-x-2 lining-nums tabular-nums">
                  <span className="font-heading text-2xl font-semibold tracking-tight">
                    {value.toLocaleString("en-US")}
                  </span>
                  <span className="text-muted-foreground">
                    {Math.round((value / total) * 100)}%
                  </span>
                </dd>
              </div>
            )
          })}
        </dl>
        <DataTable
          caption="Weekly requests by channel"
          columns={["Week", "Email", "Chat", "API"]}
          rows={weeks.map((row) => [
            row.week,
            String(row.email),
            String(row.chat),
            String(row.api),
          ])}
        />
      </div>
    </section>
  )
}

function ChannelLabel({
  x,
  y,
  width,
  height,
  index,
  label,
  last,
}: {
  x?: number | string
  y?: number | string
  width?: number | string
  height?: number | string
  index?: number
  label: string
  last: number
}) {
  if (index !== last) return null
  return (
    <text
      x={Number(x) + Number(width) + 10}
      y={Number(y) + Number(height) / 2}
      dominantBaseline="central"
      fontSize={12}
      className="fill-foreground font-medium"
    >
      {label}
    </text>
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

function requests(weeks: Week[]) {
  return weeks.reduce(
    (total, week) => total + week.email + week.chat + week.api,
    0
  )
}

const PLOT =
  "aspect-auto w-full [&_.recharts-surface:focus-visible]:rounded-md [&_.recharts-surface:focus-visible]:outline-2 [&_.recharts-surface:focus-visible]:outline-ring [&_.recharts-surface:focus-visible]:outline-solid"

const RANGES = ["4 Weeks", "8 Weeks"] as const
type Range = (typeof RANGES)[number]
type Week = (typeof WEEKS)[number]

const CHANNELS = ["email", "chat", "api"] as const

const WEEKS = [
  { week: "Aug 3", email: 28, chat: 14, api: 6 },
  { week: "Aug 10", email: 31, chat: 17, api: 9 },
  { week: "Aug 17", email: 30, chat: 16, api: 7 },
  { week: "Aug 24", email: 36, chat: 15, api: 10 },
  { week: "Aug 31", email: 33, chat: 20, api: 9 },
  { week: "Sep 7", email: 38, chat: 18, api: 11 },
  { week: "Sep 14", email: 41, chat: 21, api: 8 },
  { week: "Sep 21", email: 37, chat: 20, api: 12 },
  { week: "Sep 28", email: 42, chat: 19, api: 12 },
  { week: "Oct 5", email: 46, chat: 18, api: 14 },
  { week: "Oct 12", email: 40, chat: 23, api: 13 },
  { week: "Oct 19", email: 58, chat: 28, api: 12 },
  { week: "Oct 26", email: 50, chat: 22, api: 14 },
  { week: "Nov 2", email: 64, chat: 24, api: 16 },
  { week: "Nov 9", email: 54, chat: 30, api: 14 },
  { week: "Nov 16", email: 66, chat: 34, api: 15 },
]

const SWATCHES = {
  email: "bg-primary",
  chat: "bg-chart-2",
  api: "bg-muted-foreground/45",
}

const chartConfig = {
  email: { label: "Email", color: "var(--primary)" },
  chat: { label: "Chat", color: "var(--chart-2)" },
  api: {
    label: "API",
    color: "color-mix(in oklab, var(--muted-foreground) 45%, transparent)",
  },
} satisfies ChartConfig

function BellinghamLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <defs>
        <linearGradient
          id="charts-6-bellingham-logo"
          x1="0"
          y1="0"
          x2="0"
          y2="1"
        >
          <stop offset="0" stopColor="#2F5A4F" />
          <stop offset="1" stopColor="#0F241F" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" fill="url(#charts-6-bellingham-logo)" />
      <path
        fill="#7FE0C4"
        d="M20 9c-5 0-8 3.6-8 8.5V24l-2.5 3.5h21L28 24v-6.5C28 12.6 25 9 20 9Z"
      />
      <circle cx="20" cy="30.5" r="2.5" fill="#7FE0C4" />
    </svg>
  )
}
