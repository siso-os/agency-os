"use client";
import { BumpChart } from "../goodui/bump-chart";

export function BumpChartExample() {
  return <BumpChart title="Best sellers" periods={["Aug", "Sep", "Oct", "Nov", "Dec"]} series={[{ key: "flat", label: "Flat white", ranks: [2, 1, 1, 1, 1] }, { key: "iced", label: "Iced latte", ranks: [1, 2, 4, 5, 5] }, { key: "soup", label: "Soup", ranks: [5, 5, 3, 2, 3] }, { key: "bun", label: "Cinnamon bun", ranks: [4, 3, 2, 3, 2] }, { key: "tea", label: "Pot of tea", ranks: [3, 4, 5, 4, 4] }]} />;
}
