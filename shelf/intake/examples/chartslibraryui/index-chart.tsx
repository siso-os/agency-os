"use client";
import { IndexChart } from "../charts/index-chart";

const months = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"];
const data = months.map((month, i) => ({ month, shop: 100 + i * 2 + (i % 3) * 4, online: 40 + i * 5 + (i % 4) * 3, trade: 70 - i + (i % 5) * 3 }));

export function IndexChartExample() {
  return <IndexChart data={data} x="month" xType="time" base="2026-01" series={[{ key: "online", label: "Online" }, { key: "shop", label: "Shop" }, { key: "trade", label: "Trade" }]} highlight="online" title="Online has doubled since January" subtitle="Each line starts at 100" endLabels height={300} />;
}
