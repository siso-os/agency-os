"use client";
import { useState } from "react";
import { Grid } from "../charts/grid";
import { LiveLine } from "../charts/live-line";
import { LiveLineChart, type LiveLinePoint } from "../charts/live-line-chart";
import { LiveXAxis } from "../charts/live-x-axis";
import { LiveYAxis } from "../charts/live-y-axis";
import { useEvery } from "./use-every";

const next = (at: number) => 42 + Math.sin(at / 4) * 9 + Math.sin(at / 1.7) * 3;
const start = (): LiveLinePoint[] => { const now = Date.now() / 1000; return Array.from({ length: 40 }, (_, i) => ({ time: now - 40 + i, value: next(now - 40 + i) })); };

/** People in the shop, second by second. Give it your own points as they arrive. */
export function LiveLineChartExample() {
  const [points, setPoints] = useState(start);
  useEvery(1000, () => setPoints((was) => { const now = Date.now() / 1000; return [...was.slice(-60), { time: now, value: next(now) }]; }));
  return (
    <LiveLineChart data={points} value={points.at(-1)!.value} style={{ height: 320 }}>
      <Grid horizontal />
      <LiveLine dataKey="value" stroke="var(--chart-1)" fill pulse badge formatValue={(v) => `${Math.round(v)} in`} />
      <LiveYAxis formatValue={(v) => `${Math.round(v)}`} />
      <LiveXAxis />
    </LiveLineChart>
  );
}
