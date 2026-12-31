"use client";
import { ComboChart } from "../dashral/combo-chart";

const data = [["Jul", 212, 34], ["Aug", 236, 36], ["Sep", 198, 41], ["Oct", 251, 39], ["Nov", 284, 44], ["Dec", 330, 47]].map(([month, orders, basket]) => ({ month, orders, basket })) as { month: string; orders: number; basket: number }[];

export function ComboChartExample() {
  return <ComboChart data={data} index="month" series={[{ key: "orders", label: "Orders", type: "bar" }, { key: "basket", label: "Average basket", type: "line", axis: "right" }]} rightFormatOptions={{ style: "currency", currency: "GBP", maximumFractionDigits: 0 }} aria-label="Orders and the average basket" height={280} />;
}
