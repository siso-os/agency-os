"use client";
import { DonutChart } from "../charts/donut-chart";

const data = ([["Eat in", 18400], ["Takeaway", 9200], ["Delivery", 7600], ["Catering", 3100]] as const).map(([kind, taken]) => ({ kind, taken }));

export function DonutChartExample() {
  return <DonutChart data={data} label="kind" value="taken" format={{ kind: "currency", currency: "GBP" }} centerCaption="this month" title="Half comes from eating in" height={300} />;
}
