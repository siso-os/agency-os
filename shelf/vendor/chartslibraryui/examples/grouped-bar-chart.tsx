"use client";
import { GroupedBarChart } from "../charts/grouped-bar-chart";

const data = ([["Leeds", 41200, 38100], ["York", 33800, 35600], ["Hull", 21400, 17900], ["Ripon", 12600, 11800]] as const).map(([shop, now, before]) => ({ shop, now, before }));

export function GroupedBarChartExample() {
  return <GroupedBarChart data={data} x="shop" series={[{ key: "now", label: "This year" }, { key: "before", label: "Last year" }]} format={{ kind: "currency", currency: "GBP" }} title="Only York is behind last year" subtitle="Takings by shop, November" height={300} />;
}
