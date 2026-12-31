"use client";
import { FunnelChart } from "../charts/funnel-chart";

const data = [{ label: "Asked", value: 1240 }, { label: "Quoted", value: 760 }, { label: "Agreed", value: 412 }, { label: "Paid", value: 388 }];

export function FunnelChartExample() {
  return <FunnelChart data={data} color="var(--chart-1)" layers={3} className="h-80 w-full" formatValue={(v) => v.toLocaleString("en-GB")} />;
}
