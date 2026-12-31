"use client";
import { StackedAreaChart } from "../charts/stacked-area-chart";

const months = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"];
const data = months.map((month, i) => ({ month, shop: 420 + (i % 4) * 30, online: 140 + i * 34, trade: 90 + (i % 5) * 22 }));

export function StackedAreaChartExample() {
  return <StackedAreaChart data={data} x="month" xType="time" series={[{ key: "shop", label: "Shop" }, { key: "online", label: "Online" }, { key: "trade", label: "Trade" }]} title="All the growth is online" subtitle="Orders each month, 2026" height={300} />;
}
