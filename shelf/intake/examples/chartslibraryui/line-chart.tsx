"use client";
import { LineChart } from "../charts/line-chart";

const months = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"];
const data = months.map((month, i) => ({ month, now: [31, 29, 36, 41, 44, 52, 58, 55, 49, 47, 56, 71][i], before: [28, 30, 31, 35, 39, 43, 47, 46, 44, 41, 45, 52][i] }));

export function LineChartExample() {
  return <LineChart data={data} x="month" xType="time" series={[{ key: "now", label: "2026" }, { key: "before", label: "2025", dashed: true }]} title="Ahead of last year since April" subtitle="Bookings a day" endLabels references={[{ value: 60, label: "Full" }]} height={300} />;
}
