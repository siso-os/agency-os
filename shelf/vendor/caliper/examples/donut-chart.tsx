"use client";
import { DonutChart } from "../ui/donut-chart";

export function DonutChartExample() {
  return <DonutChart label="Where orders come from" data={[{ id: "in", label: "Eat in", value: 184 }, { id: "take", label: "Takeaway", value: 92 }, { id: "door", label: "Delivery", value: 76 }, { id: "cater", label: "Catering", value: 31 }]} />;
}
