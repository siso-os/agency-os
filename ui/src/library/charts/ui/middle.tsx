// origin: siso build. What stands in the hole of a ring: it asks the chart where its middle is, so names above or below never
// push it off, and it takes the size its words need.
import type { ReactNode } from "react";
import { usePlotArea } from "recharts";

export function ChartMiddle({ half, children }: { half?: boolean; children: (room: number) => ReactNode }) {
  const area = usePlotArea();
  if (!area) return null;
  // The rings end at eight tenths of the plot and their hole at 62 % of that.
  const across = Math.min(area.width, area.height) * (half ? 1 : .8 * .62), wide = Math.max(60, across), tall = half ? 64 : Math.max(40, across);
  return (
    <foreignObject x={area.x + area.width / 2 - wide / 2} y={half ? area.y + area.height - tall : area.y + area.height / 2 - tall / 2} width={wide} height={tall} style={{ pointerEvents: "none", overflow: "visible" }}>
      <div className="kit-chart-middle" data-half={half || undefined}>{children(wide * .86)}</div>
    </foreignObject>
  );
}
