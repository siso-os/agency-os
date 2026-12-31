"use client";
import { DonutChart } from "../creance/donut-chart/DonutChart";

export function DonutChartExample() {
  return <DonutChart label="How people pay" data={[{ label: "Card", value: 62 }, { label: "Phone", value: 24 }, { label: "Cash", value: 9 }, { label: "Voucher", value: 5 }]} centerLabel="86% tap" unit="%" />;
}
