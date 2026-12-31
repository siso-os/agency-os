"use client";
import { ComboChart } from "../charts/combo-chart";

const data = ([["Jul", 212, 34], ["Aug", 236, 36], ["Sep", 198, 41], ["Oct", 251, 39], ["Nov", 284, 44], ["Dec", 330, 47]] as const).map(([month, orders, basket]) => ({ month, orders, basket }));

export function ComboChartExample() {
  return <ComboChart data={data} x="month" top={{ key: "basket", label: "Average basket", type: "line", format: { kind: "currency", currency: "GBP" } }} bottom={{ key: "orders", label: "Orders", type: "bar" }} title="More orders, and bigger ones" subtitle="July to December 2026" height={320} />;
}
