"use client";
import { PieChart } from "../charts/pie-chart";

const data = ([["Card", 62], ["Phone", 24], ["Cash", 9], ["Voucher", 5]] as const).map(([way, share]) => ({ way, share }));

export function PieChartExample() {
  return <PieChart data={data} label="way" value="share" format={{ unit: "%" }} title="Nine in ten pay without cash" height={300} />;
}
