"use client";
import { AreaChart } from "../goodui/area-chart";

const day = (label: string, value: number) => ({ label, value });
const ranges = [
  { key: "week", label: "Week", data: [day("Mon", 1240), day("Tue", 1310), day("Wed", 1680), day("Thu", 2150), day("Fri", 3840), day("Sat", 4420), day("Sun", 2960)] },
  { key: "year", label: "Year", data: ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((month, i) => day(month, [18200, 17400, 21900, 24600, 28100, 31800, 36200, 35400, 29700, 26800, 30100, 41300][i] ?? 0)) },
];

export function AreaChartExample() {
  return <AreaChart title="Money taken" ranges={ranges} defaultRange="week" headline="total" format={{ style: "currency", currency: "GBP", maximumFractionDigits: 0 }} locale="en-GB" />;
}
