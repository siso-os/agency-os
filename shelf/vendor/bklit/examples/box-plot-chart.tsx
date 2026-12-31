"use client";
import { Bar } from "../charts/bar";
import { BarChart } from "../charts/bar-chart";
import { BarTick, BarWhisker } from "../charts/bar-whisker";
import { BarXAxis } from "../charts/bar-x-axis";
import { boxPlotData } from "../charts/box-plot";
import { Grid } from "../charts/grid";
import { ChartTooltip } from "../charts/tooltip/chart-tooltip";
import { YAxis } from "../charts/y-axis";

/* `boxPlotData` works the box, the whiskers and the odd ones out from the raw minutes. */
const data = boxPlotData([
  { crew: "Starters", values: [8, 11, 9, 12, 26, 10, 13, 9] },
  { crew: "Grill", values: [17, 22, 19, 24, 41, 20, 21, 23] },
  { crew: "Desserts", values: [6, 7, 9, 8, 7, 19, 8, 6] },
  { crew: "Bar", values: [3, 5, 4, 6, 5, 4, 12, 4] },
]);
const summary = [["Slowest", "boxMax"], ["Usual, slow end", "boxQ3"], ["Middle", "boxMedian"], ["Usual, quick end", "boxQ1"], ["Quickest", "boxMin"]] as const;

export function BoxPlotChartExample() {
  return (
    <BarChart data={data} xDataKey="crew" margin={{ top: 16, right: 8, bottom: 40, left: 56 }}>
      <Grid horizontal />
      <BarWhisker highKey="boxMax" lowKey="boxMin" outliersKey="boxOutliers" />
      <Bar baseKey="boxQ1" dataKey="boxQ3" lineCap={4} />
      <BarTick valueKey="boxMedian" />
      <YAxis formatValue={(v) => `${v} min`} />
      <BarXAxis />
      <ChartTooltip rows={(p) => summary.map(([label, key]) => ({ color: "var(--chart-line-primary)", label, value: `${Math.round(Number(p[key]))} min` }))} />
    </BarChart>
  );
}
