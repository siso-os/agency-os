"use client";
import { BarChart } from "../charts/bar-chart";

const data = ([["Mon", 1240], ["Tue", 1310], ["Wed", 1680], ["Thu", 2150], ["Fri", 3840], ["Sat", 4420], ["Sun", 2960]] as const).map(([day, taken]) => ({ day, taken }));

export function BarChartExample() {
  return <BarChart data={data} x="day" y="taken" label="Taken" format={{ kind: "currency", currency: "GBP" }} highlight="Sat" title="Saturday pays for the week" subtitle="Money taken by day, last week" height={300} />;
}
