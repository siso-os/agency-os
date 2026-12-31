"use client";
import { WaffleChart } from "../arc/waffle-chart/waffle-chart";

export function WaffleChartExample() {
  return (
    <WaffleChart label="Where the flour goes" unit="kg" data={[{ key: "rye", label: "Rye", value: 218 }, { key: "white", label: "White", value: 132 }, { key: "pastry", label: "Pastry", value: 76 }, { key: "cake", label: "Cakes", value: 61 }, { key: "other", label: "Trying things", value: 20 }]} />
  );
}
