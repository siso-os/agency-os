"use client";
import { ScatterChart } from "../charts/scatter-chart";

const data = Array.from({ length: 36 }, (_, i) => { const metres = 200 + ((i * 397) % 4200); return { name: `Order ${i + 1}`, metres, minutes: Math.round(9 + metres / 180 + ((i * 13) % 9)), kind: i % 3 ? "Bike" : "Van" }; });

export function ScatterChartExample() {
  return <ScatterChart data={data} x="metres" y="minutes" group="kind" name="name" xLabel="How far" yLabel="How long" xFormat={{ unit: "m" }} yFormat={{ unit: "min" }} trend title="Every kilometre adds five minutes" height={320} />;
}
