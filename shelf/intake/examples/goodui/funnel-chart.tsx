"use client";
import { FunnelChart } from "../goodui/funnel-chart";

export function FunnelChartExample() {
  return <FunnelChart title="From asking to paying" stages={[{ label: "Asked", value: 1240 }, { label: "Quoted", value: 760 }, { label: "Agreed", value: 412 }, { label: "Paid", value: 388 }]} showDropOff showConversion />;
}
