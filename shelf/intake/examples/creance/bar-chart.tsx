"use client";
import { BarChart } from "../creance/bar-chart/BarChart";

export function BarChartExample() {
  return <BarChart label="Money taken by shop" labels={["Leeds", "York", "Hull", "Ripon", "Selby", "Whitby"]} series={[{ name: "Taken", values: [41, 34, 21, 13, 17, 26] }]} highlight={0} formatValue={(value) => `£${value}k`} />;
}
