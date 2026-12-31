"use client";
import { SlopeChart } from "../arc/slope-chart/slope-chart";

export function SlopeChartExample() {
  return (
    <SlopeChart data={[{ key: "shop", label: "In the shop", start: 3.1, end: 4.6 }, { key: "web", label: "Website", start: 3.4, end: 3.6 }, { key: "phone", label: "Phone", start: 1.9, end: 1.3 }]} label="Repeat orders, by where they came from" startLabel="Spring" endLabel="Autumn" highlightKey="shop" formatValue={(value) => `${value.toFixed(1)}%`} />
  );
}
