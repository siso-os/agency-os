"use client";
import { LineChart } from "../goodui/line-chart";

export function LineChartExample() {
  return <LineChart title="Bookings a day" categories={["Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb"]} series={[{ key: "now", label: "This year", data: [41, 44, 52, 49, 56, 71, 58, 61] }, { key: "before", label: "Last year", data: [35, 39, 43, 41, 45, 52, 44, 46] }]} forecastFrom={6} />;
}
