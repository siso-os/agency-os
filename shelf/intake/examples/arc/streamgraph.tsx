"use client";
import { Streamgraph } from "../arc/streamgraph/streamgraph";

export function StreamgraphExample() {
  return (
    <Streamgraph label="What people buy, week by week" unit="orders" categoryLabel="Week" series={[{ key: "bread", label: "Bread" }, { key: "pastry", label: "Pastry" }, { key: "cakes", label: "Cakes" }]} data={Array.from({ length: 24 }, (_, i) => ({ key: String(i), label: `Week ${i + 1}`, axisLabel: i % 4 === 0 ? `Week ${i + 1}` : undefined, values: { bread: Math.round(60 + 18 * Math.sin(i / 3)), pastry: Math.round(40 + 14 * Math.sin(i / 4 + 2)), cakes: Math.round(22 + 12 * Math.sin(i / 2.4 + 4)) } }))} />
  );
}
