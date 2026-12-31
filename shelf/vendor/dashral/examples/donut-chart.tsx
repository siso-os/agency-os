"use client";
import { DonutChart } from "../dashral/donut-chart";

export function DonutChartExample() {
  return <DonutChart data={[{ label: "Eat in", value: 184 }, { label: "Takeaway", value: 92 }, { label: "Delivery", value: 76 }, { label: "Catering", value: 31 }]} aria-label="Where orders come from" />;
}
