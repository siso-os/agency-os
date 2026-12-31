"use client";
import { AreaChart } from "../charts/area-chart";

const months = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"];
const data = [18200, 17400, 21900, 24600, 28100, 31800, 36200, 35400, 29700, 26800, 30100, 41300].map((taken, i) => ({ month: months[i], taken }));

export function AreaChartExample() {
  return <AreaChart data={data} x="month" xType="time" series={[{ key: "taken", label: "Taken" }]} format={{ kind: "currency", currency: "GBP" }} title="December is the best month yet" subtitle="Money taken each month, 2026" gradient height={300} />;
}
