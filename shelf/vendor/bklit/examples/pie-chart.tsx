"use client";
import { PieCenter } from "../charts/pie-center";
import { PieChart } from "../charts/pie-chart";
import { PieSlice } from "../charts/pie-slice";

const data = [{ label: "Lunch", value: 4180, color: "var(--chart-1)" }, { label: "Dinner", value: 6920, color: "var(--chart-2)" }, { label: "Bar", value: 2340, color: "var(--chart-3)" }, { label: "Takeaway", value: 1560, color: "var(--chart-4)" }];

export function PieChartExample() {
  return (
    <PieChart data={data} size={300} innerRadius={88} padAngle={0.02} cornerRadius={6} className="mx-auto">
      {data.map((one, i) => <PieSlice key={one.label} index={i} hoverEffect="grow" />)}
      <PieCenter defaultLabel="Taken today" prefix="£" />
    </PieChart>
  );
}
