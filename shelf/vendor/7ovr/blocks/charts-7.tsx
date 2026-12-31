"use client"

import * as React from "react"
import { Bar, BarChart, XAxis, YAxis } from "recharts"

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../ui/card"
import { type ChartConfig, ChartContainer } from "../ui/chart"
import { cn } from "../lib/utils"
import { CreditCard, KeyRound, Plug, Settings, Upload } from "lucide-react"

export default function ChartsBlock() {
  const draw = useDrawIn()
  const [lead] = TOPICS

  return (
    <section className="flex w-full justify-center bg-background px-4 py-12 text-foreground sm:px-6">
      <Card className="w-full max-w-xl">
        <CardHeader>
          <CardTitle role="heading" aria-level={2} className="font-heading">
            What People Ask About
          </CardTitle>
          <CardDescription>
            <span className="font-medium text-foreground">
              {Math.round((lead.requests / TOTAL) * 100)}%
            </span>{" "}
            of {TOTAL} requests in the last 30 days were about{" "}
            <span className="font-medium text-foreground">signing in</span>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="relative">
            <ChartContainer
              aria-hidden="true"
              config={chartConfig}
              className="absolute inset-0 aspect-auto"
            >
              <BarChart
                accessibilityLayer={false}
                tabIndex={-1}
                data={TOPICS.map((topic, index) => ({
                  ...topic,
                  fillOpacity: index === 0 ? 1 : 0.14,
                }))}
                layout="vertical"
                barCategoryGap={3}
                margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
              >
                <XAxis
                  hide
                  type="number"
                  domain={[0, "dataMax"]}
                  tick={{ fill: "var(--muted-foreground)" }}
                />
                <YAxis
                  hide
                  type="category"
                  dataKey="name"
                  tick={{ fill: "var(--muted-foreground)" }}
                />
                <Bar
                  dataKey="requests"
                  fill="var(--color-requests)"
                  radius={6}
                  {...draw}
                />
              </BarChart>
            </ChartContainer>
            <ol className="relative">
              {TOPICS.map((topic, index) => (
                <li
                  key={topic.name}
                  className={cn(
                    "flex h-14 items-center gap-3 px-4 text-sm",
                    index === 0 && "text-primary-foreground"
                  )}
                >
                  <span className="[&_svg]:size-4">{topic.icon}</span>
                  <span className="min-w-0 flex-1 font-medium text-balance">
                    {topic.name}
                  </span>
                  <span className="font-heading text-lg font-semibold lining-nums tabular-nums">
                    {topic.requests.toLocaleString("en-US")}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </CardContent>
      </Card>
    </section>
  )
}

function useDrawIn() {
  const [drawn, setDrawn] = React.useState(false)
  return {
    isAnimationActive: drawn ? false : ("auto" as const),
    onAnimationEnd: () => setDrawn(true),
  }
}

const TOPICS = [
  {
    name: "Account access and recovery",
    requests: 132,
    icon: (
      <KeyRound
        aria-hidden
      />
    ),
  },
  {
    name: "Billing and plan changes",
    requests: 104,
    icon: (
      <CreditCard
        aria-hidden
      />
    ),
  },
  {
    name: "Workspace settings",
    requests: 76,
    icon: (
      <Settings
        aria-hidden
      />
    ),
  },
  {
    name: "Imports and exports",
    requests: 52,
    icon: (
      <Upload
        aria-hidden
      />
    ),
  },
  {
    name: "Third-party connections",
    requests: 36,
    icon: (
      <Plug
        aria-hidden
      />
    ),
  },
]

const TOTAL = TOPICS.reduce((total, topic) => total + topic.requests, 0)

const chartConfig = {
  requests: { label: "Requests", color: "var(--primary)" },
} satisfies ChartConfig
