"use client";
import { SunburstCenter } from "../charts/sunburst-center";
import { SunburstChart } from "../charts/sunburst-chart";
import type { SunburstNode } from "../charts/sunburst-data";
import { SunburstLabels } from "../charts/sunburst-labels";
import { SunburstSegment } from "../charts/sunburst-segment";

const data: SunburstNode = { name: "Costs", children: [
  { name: "People", color: "var(--chart-1)", children: [{ name: "Kitchen", value: 42 }, { name: "Floor", value: 31 }, { name: "Office", value: 12 }] },
  { name: "Food", color: "var(--chart-2)", children: [{ name: "Fresh", value: 28 }, { name: "Dry", value: 14 }, { name: "Drinks", value: 17 }] },
  { name: "Place", color: "var(--chart-3)", children: [{ name: "Rent", value: 24 }, { name: "Power", value: 9 }] },
  { name: "Growth", color: "var(--chart-4)", value: 13 },
] };
const count = (node: SunburstNode): number => 1 + (node.children ?? []).reduce((sum, one) => sum + count(one), 0);

/** Press a slice to step into it; press the middle to step back out. */
export function SunburstChartExample() {
  return (
    <SunburstChart data={data} size={380} className="mx-auto">
      {Array.from({ length: count(data) - 1 }, (_, i) => <SunburstSegment key={i} index={i} />)}
      <SunburstLabels />
      <SunburstCenter />
    </SunburstChart>
  );
}
