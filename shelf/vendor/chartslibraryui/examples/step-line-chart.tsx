"use client";
import { StepLineChart } from "../charts/step-line-chart";

const data = ([["2026-01-01", 3.2], ["2026-03-10", 3.4], ["2026-05-22", 3.4], ["2026-07-01", 3.6], ["2026-10-14", 3.9], ["2026-12-20", 3.9]] as const).map(([day, price]) => ({ day, price }));

export function StepLineChartExample() {
  return <StepLineChart data={data} x="day" xType="time" series={[{ key: "price", label: "Flat white" }]} format={{ kind: "currency", currency: "GBP", decimals: 2 }} title="Three price rises in a year" subtitle="Price of a flat white" height={300} />;
}
