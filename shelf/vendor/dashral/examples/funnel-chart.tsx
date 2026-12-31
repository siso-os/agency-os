"use client";
import { FunnelChart } from "../dashral/funnel-chart";

export function FunnelChartExample() {
  return <FunnelChart data={[{ label: "Asked", value: 1240 }, { label: "Quoted", value: 760 }, { label: "Agreed", value: 412 }, { label: "Paid", value: 388 }]} showLost aria-label="From asking to paying" height={260} />;
}
