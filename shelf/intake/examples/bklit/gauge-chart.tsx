"use client";
import { Gauge } from "../charts/gauge";

export function GaugeChartExample() {
  return <Gauge value={72} centerValue={72} defaultLabel="Of the month's goal" suffix="%" totalNotches={44} activeFill="var(--chart-1)" inactiveFill="var(--chart-grid)" className="mx-auto max-w-sm" />;
}
