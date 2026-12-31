"use client";
import { Candlestick } from "../charts/candlestick";
import { CandlestickChart } from "../charts/candlestick-chart";
import { Grid } from "../charts/grid";
import { ChartTooltip } from "../charts/tooltip/chart-tooltip";
import { XAxis } from "../charts/x-axis";
import { YAxis } from "../charts/y-axis";

let price = 182;
const data = Array.from({ length: 30 }, (_, i) => {
  const open = price, close = Math.round((open + Math.sin(i * 0.9) * 5 + Math.cos(i * 2.3) * 3) * 10) / 10;
  price = close;
  return { date: new Date(2026, 10, 1 + i), open, close, high: Math.max(open, close) + 1.5 + (i % 3), low: Math.min(open, close) - 1.5 - (i % 2) };
});

export function CandlestickChartExample() {
  return (
    <CandlestickChart data={data} margin={{ top: 16, right: 12, bottom: 36, left: 52 }}>
      <Grid horizontal />
      <Candlestick />
      <YAxis formatValue={(v) => `£${Math.round(v)}`} />
      <XAxis />
      <ChartTooltip rows={(p) => (["open", "high", "low", "close"] as const).map((key) => ({ color: Number(p.close) >= Number(p.open) ? "var(--chart-positive)" : "var(--chart-negative)", label: key, value: `£${Number(p[key]).toFixed(1)}` }))} />
    </CandlestickChart>
  );
}
