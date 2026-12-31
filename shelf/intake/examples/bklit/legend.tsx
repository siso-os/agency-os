"use client";
import { Legend, LegendItem, LegendLabel, LegendMarker, LegendProgress, LegendValue } from "../charts/legend";

const items = [{ label: "Dinner", value: 6920, maxValue: 15000, color: "var(--chart-1)" }, { label: "Lunch", value: 4180, maxValue: 15000, color: "var(--chart-2)" }, { label: "Bar", value: 2340, maxValue: 15000, color: "var(--chart-3)" }];

export function LegendExample() {
  return (
    <Legend items={items} title="Taken today" className="mx-auto max-w-sm">
      <LegendItem className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1">
        <LegendMarker />
        <LegendLabel />
        <LegendValue />
        <div className="col-span-3"><LegendProgress /></div>
      </LegendItem>
    </Legend>
  );
}
