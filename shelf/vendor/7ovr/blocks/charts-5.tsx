"use client"

import * as React from "react"
import { Pie, PieChart } from "recharts"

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
import { Globe, Link, Mail, Search, Share2 } from "lucide-react"

export default function ChartsBlock() {
  const draw = useDrawIn()

  return (
    <section className="flex w-full justify-center bg-background px-4 py-12 text-foreground sm:px-6">
      <Card className="w-full max-w-3xl gap-0 py-0 md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
        <div className="relative flex items-center justify-center p-4 max-md:order-2 md:border-r">
          <ChartContainer
            config={chartConfig}
            className="aspect-square w-full max-w-72 [&_.recharts-tooltip-wrapper]:z-10"
          >
            <PieChart
              tabIndex={-1}
              accessibilityLayer={false}
              role="img"
              aria-label={`${TOTAL.toLocaleString("en-US")} readers split by source`}
            >
              <ChartTooltip
                isAnimationActive={false}
                content={
                  <ChartTooltipContent
                    labelFormatter={(_, items) => items[0]?.name}
                    formatter={(value) => (
                      <div className="grid w-full gap-1.5">
                        <TooltipRow
                          label="Readers"
                          value={Number(value).toLocaleString("en-US")}
                        />
                        <TooltipRow
                          label="Share"
                          value={share(Number(value))}
                        />
                      </div>
                    )}
                  />
                }
              />
              <Pie
                rootTabIndex={-1}
                data={SOURCES.map((source) => ({
                  ...source,
                  fill: `var(--color-${source.key})`,
                }))}
                dataKey="readers"
                nameKey="name"
                startAngle={90}
                endAngle={-270}
                innerRadius="50%"
                outerRadius="72%"
                stroke="var(--card)"
                strokeWidth={3}
                label={({ x, y, textAnchor, value }) => (
                  <text
                    x={x}
                    y={y}
                    textAnchor={textAnchor}
                    dominantBaseline="central"
                    fontSize={12}
                    className="fill-foreground font-medium lining-nums tabular-nums"
                  >
                    {share(Number(value))}
                  </text>
                )}
                labelLine={false}
                {...draw}
              />
            </PieChart>
          </ChartContainer>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 grid place-content-center text-center"
          >
            <p className="font-heading text-2xl font-semibold tracking-tight lining-nums tabular-nums">
              {TOTAL.toLocaleString("en-US")}
            </p>
            <p className="text-sm text-muted-foreground">Readers</p>
          </div>
        </div>

        <div className="contents md:flex md:flex-col">
          <CardHeader className="pt-6">
            <CardTitle
              role="heading"
              aria-level={2}
              className="flex items-center gap-2 font-heading"
            >
              <AllendaleLogo className="size-6 rounded-md" />
              Where Readers Come From
            </CardTitle>
            <CardDescription>
              <span className="font-medium text-foreground">Search</span> and{" "}
              <span className="font-medium text-foreground">referrals</span>{" "}
              brought {share(SOURCES[0].readers + SOURCES[1].readers)} of
              November
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-3 pb-3 max-md:order-3">
            <ul className="divide-y text-sm">
              {SOURCES.map((source) => (
                <li
                  key={source.key}
                  className="grid grid-cols-[auto_auto_minmax(0,1fr)_auto_2.75rem] items-center gap-3 py-3 lining-nums tabular-nums"
                >
                  <span
                    aria-hidden="true"
                    className={cn("size-2.5 rounded-sm", source.swatch)}
                  />
                  <span className="text-muted-foreground [&_svg]:size-4">
                    {source.icon}
                  </span>
                  <span className="font-medium">{source.name}</span>
                  <span>{source.readers.toLocaleString("en-US")}</span>
                  <span className="text-right text-muted-foreground">
                    {share(source.readers)}
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </div>
      </Card>
    </section>
  )
}

function TooltipRow({
  label,
  value,
}: {
  label: string
  value: React.ReactNode
}) {
  return (
    <div className="flex w-full justify-between gap-4">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium lining-nums tabular-nums">{value}</span>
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

function share(value: number) {
  return `${Math.round((value / TOTAL) * 100)}%`
}

const SOURCES = [
  {
    key: "search",
    name: "Search",
    readers: 4820,
    swatch: "bg-chart-5 dark:bg-chart-1",
    icon: (
      <Search
        aria-hidden
      />
    ),
  },
  {
    key: "referral",
    name: "Referrals",
    readers: 3110,
    swatch: "bg-chart-4 dark:bg-chart-2",
    icon: (
      <Link
        aria-hidden
      />
    ),
  },
  {
    key: "social",
    name: "Social",
    readers: 2240,
    swatch: "bg-chart-3",
    icon: (
      <Share2
        aria-hidden
      />
    ),
  },
  {
    key: "direct",
    name: "Direct",
    readers: 1680,
    swatch: "bg-chart-2 dark:bg-chart-4",
    icon: (
      <Globe
        aria-hidden
      />
    ),
  },
  {
    key: "email",
    name: "Email",
    readers: 940,
    swatch: "bg-chart-1 dark:bg-chart-5",
    icon: (
      <Mail
        aria-hidden
      />
    ),
  },
]

const TOTAL = SOURCES.reduce((total, source) => total + source.readers, 0)

const chartConfig = {
  search: { theme: { light: "var(--chart-5)", dark: "var(--chart-1)" } },
  referral: { theme: { light: "var(--chart-4)", dark: "var(--chart-2)" } },
  social: { color: "var(--chart-3)" },
  direct: { theme: { light: "var(--chart-2)", dark: "var(--chart-4)" } },
  email: { theme: { light: "var(--chart-1)", dark: "var(--chart-5)" } },
} satisfies ChartConfig

function AllendaleLogo({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <defs>
        <linearGradient
          id="charts-5-allendale-logo"
          x1="0"
          y1="0"
          x2="0"
          y2="1"
        >
          <stop offset="0" stopColor="#2A7186" />
          <stop offset="1" stopColor="#0D2F3A" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" fill="url(#charts-5-allendale-logo)" />
      <path fill="#F3E9D2" d="M12 22a8 8 0 0 1 16 0Z" />
      <rect x="9" y="25" width="22" height="2.5" rx="1.25" fill="#F3E9D2" />
      <rect
        x="12"
        y="29.5"
        width="16"
        height="2.5"
        rx="1.25"
        fill="#F3E9D2"
        opacity="0.6"
      />
    </svg>
  )
}
