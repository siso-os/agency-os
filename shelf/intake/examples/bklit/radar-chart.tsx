"use client";
import { RadarArea } from "../charts/radar-area";
import { RadarAxis } from "../charts/radar-axis";
import { RadarChart } from "../charts/radar-chart";
import { RadarGrid } from "../charts/radar-grid";
import { RadarLabels } from "../charts/radar-labels";

const metrics = [{ key: "speed", label: "Speed" }, { key: "care", label: "Care" }, { key: "sales", label: "Sales" }, { key: "stock", label: "Stock" }, { key: "team", label: "Team" }];
const data = [{ label: "City shop", color: "var(--chart-1)", values: { speed: 82, care: 91, sales: 74, stock: 66, team: 88 } }, { label: "Harbour shop", color: "var(--chart-2)", values: { speed: 68, care: 77, sales: 92, stock: 81, team: 70 } }];

export function RadarChartExample() {
  return (
    <RadarChart data={data} metrics={metrics} size={360} className="mx-auto">
      <RadarGrid />
      <RadarAxis />
      <RadarLabels />
      {data.map((one, i) => <RadarArea key={one.label} index={i} />)}
    </RadarChart>
  );
}
