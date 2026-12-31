"use client";
import { LineChart } from "../creance/line-chart/LineChart";

export function LineChartExample() {
  return <LineChart label="Bookings a day" labels={["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]} series={[{ name: "This year", values: [41, 44, 52, 49, 56, 71] }, { name: "Last year", values: [35, 39, 43, 41, 45, 52], style: "dashed" }]} />;
}
