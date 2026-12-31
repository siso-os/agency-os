"use client";
import { Ring } from "../charts/ring";
import { RingCenter } from "../charts/ring-center";
import { RingChart } from "../charts/ring-chart";

const data = [{ label: "Bookings", value: 84, maxValue: 100, color: "var(--chart-1)" }, { label: "Reviews", value: 31, maxValue: 50, color: "var(--chart-2)" }, { label: "Training", value: 9, maxValue: 12, color: "var(--chart-3)" }];

export function RingChartExample() {
  return (
    <RingChart data={data} size={300} strokeWidth={16} ringGap={8} className="mx-auto">
      {data.map((one, i) => <Ring key={one.label} index={i} />)}
      <RingCenter defaultLabel="Done this month" />
    </RingChart>
  );
}
