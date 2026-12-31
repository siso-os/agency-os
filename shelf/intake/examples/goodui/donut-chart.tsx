"use client";
import { DonutChart } from "../goodui/donut-chart";

export function DonutChartExample() {
  return <DonutChart title="Where orders come from" data={[{ label: "Eat in", value: 184 }, { label: "Takeaway", value: 92 }, { label: "Delivery", value: 76 }, { label: "Catering", value: 31 }]} />;
}
