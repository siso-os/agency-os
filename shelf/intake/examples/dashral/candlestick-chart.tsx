"use client";
import { CandlestickChart } from "../dashral/candlestick-chart";

// A made-up share price: each day opens where the last one closed.
let last = 182;
const data = Array.from({ length: 34 }, (_, i) => { const open = last, close = open + Math.sin(i * 1.7) * 4 + Math.cos(i * .6) * 2.2 + .35; last = close; return { time: `2026-${i < 17 ? "10" : "11"}-${String((i % 17) + 9).padStart(2, "0")}`, open, close, high: Math.max(open, close) + 1.8 + (i % 3), low: Math.min(open, close) - 1.6 - (i % 4) * .6, volume: 900 + ((i * 431) % 1400) }; });

export function CandlestickChartExample() {
  return <CandlestickChart data={data} showVolume aria-label="Share price" height={300} formatOptions={{ style: "currency", currency: "GBP" }} locale="en-GB" />;
}
