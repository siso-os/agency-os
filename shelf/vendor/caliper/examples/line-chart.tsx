"use client";
import { LineChart } from "../ui/line-chart";

const data = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((label, i) => ({ id: label, label, values: { now: [41, 44, 52, 49, 56, 71][i], before: [35, 39, 43, 41, 45, 52][i] } }));

export function LineChartExample() {
  return <LineChart label="Bookings a day" data={data} series={[{ id: "now", label: "This year" }, { id: "before", label: "Last year" }]} />;
}
