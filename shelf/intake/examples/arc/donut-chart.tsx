"use client";
import { DonutChart } from "../arc/donut-chart/donut-chart";

export function DonutChartExample() {
  return (
    <DonutChart label="Where orders come from" unit="orders" data={[{ key: "shop", label: "In the shop", value: 4210 }, { key: "web", label: "Website", value: 2380 }, { key: "phone", label: "Phone", value: 1190 }, { key: "trade", label: "Trade", value: 640 }]} />
  );
}
