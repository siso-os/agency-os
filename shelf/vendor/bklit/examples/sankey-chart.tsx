"use client";
import { SankeyChart, SankeyLink, SankeyNode, SankeyTooltip } from "../charts/sankey";

const names = ["Walk in", "Website", "Phone", "Table", "Takeaway", "Card", "Cash"];
const data = {
  nodes: names.map((name) => ({ name })),
  links: [[0, 3, 120], [1, 3, 86], [1, 4, 64], [2, 3, 34], [2, 4, 41], [3, 5, 198], [3, 6, 42], [4, 5, 92], [4, 6, 13]].map(([source, target, value]) => ({ source: source!, target: target!, value: value! })),
};
const colour = (_: unknown, i: number) => `var(--chart-${(i % 5) + 1})`;

export function SankeyChartExample() {
  return (
    <SankeyChart data={data} margin={{ top: 12, right: 84, bottom: 12, left: 84 }}>
      <SankeyLink getNodeColor={colour} useGradient />
      <SankeyNode getNodeColor={colour} showLabels />
      <SankeyTooltip />
    </SankeyChart>
  );
}
