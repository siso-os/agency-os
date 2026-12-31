"use client";
import { HistogramRange } from "../ui/histogram-range";

const prices = Array.from({ length: 240 }, (_, i) => Math.round(90 + 60 * Math.sin(i * 12.99) + 45 * Math.cos(i * 4.14) + ((i * 7) % 60)));

export function HistogramRangeExample() {
  return <HistogramRange data={prices} min={0} max={260} defaultValue={[80, 180]} formatValue={(value) => `£${value}`} showValues showCount className="max-w-md" />;
}
