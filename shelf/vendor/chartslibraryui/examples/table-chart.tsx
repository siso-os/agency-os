"use client";
import { TableChart } from "../charts/table-chart";

const data = ([["Leeds", 41200, 0.081, [28, 31, 33, 36, 38, 41]], ["York", 33800, -0.051, [37, 36, 35, 36, 34, 34]], ["Hull", 21400, 0.196, [15, 16, 18, 18, 20, 21]], ["Ripon", 12600, 0.068, [11, 12, 11, 12, 12, 13]]] as const).map(([shop, taken, change, months]) => ({ shop, taken, change, months }));

export function TableChartExample() {
  return <TableChart data={data} columns={[{ key: "shop", label: "Shop" }, { key: "taken", label: "Taken", type: "bar", format: { kind: "currency", currency: "GBP" } }, { key: "change", label: "On last year", type: "delta", format: { kind: "percent", signed: true } }, { key: "months", label: "Six months", type: "sparkline" }]} sortBy={{ key: "taken", dir: "desc" }} title="Hull is growing fastest" subtitle="Takings by shop, November" />;
}
