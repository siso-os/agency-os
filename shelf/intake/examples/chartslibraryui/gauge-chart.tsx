"use client";
import { GaugeChart } from "../charts/gauge-chart";

export function GaugeChartExample() {
  return <GaugeChart value={82} max={100} target={90} caption="of tables booked for Saturday" format={{ unit: "%" }} title="Saturday is filling up" height={260} />;
}
