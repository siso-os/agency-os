"use client";
import { useState } from "react";
import { BrushChart } from "../arc/brush-chart/brush-chart";

const days = Array.from({ length: 240 }, (_, i) => ({ date: Date.UTC(2026, 3, 1 + i), value: Math.round(420 + i * 1.6 + 90 * Math.sin(i / 11) + 30 * Math.sin(i / 2.3)) }));

export function BrushChartExample() {
  const [range, setRange] = useState<[number, number]>([days[150]!.date, days[239]!.date]);
  return (
    <BrushChart data={days} label="Visitors a day" unit="visitors" range={range} onRangeChange={setRange} annotations={[{ date: Date.UTC(2026, 9, 14), label: "New shop", description: "The harbour shop opened" }]} />
  );
}
