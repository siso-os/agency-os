"use client";
import { SlopeChart } from "../charts/slope-chart";

const data = ([["Leeds", 62, 81], ["York", 74, 69], ["Hull", 41, 58], ["Ripon", 55, 57]] as const).map(([shop, before, now]) => ({ shop, before, now }));

export function SlopeChartExample() {
  return <SlopeChart data={data} label="shop" from="before" to="now" fromLabel="Spring" toLabel="Autumn" format={{ unit: "%" }} highlight={["Leeds"]} title="Leeds went from third to first" subtitle="Tables booked ahead" height={320} />;
}
