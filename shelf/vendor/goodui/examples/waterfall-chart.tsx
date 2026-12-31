"use client";
import { WaterfallChart } from "../goodui/waterfall-chart";

export function WaterfallChartExample() {
  return <WaterfallChart title="What was kept" steps={[{ label: "Taken", value: 41300 }, { label: "Food", value: -9200 }, { label: "Wages", value: -18400 }, { label: "Rent", value: -6400 }, { label: "Grant", value: 2500 }, { label: "Kept", value: 9800, total: true }]} format={{ style: "currency", currency: "GBP", notation: "compact" }} locale="en-GB" valueLabels />;
}
