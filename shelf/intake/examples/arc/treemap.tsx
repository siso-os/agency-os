"use client";
import { Treemap } from "../arc/treemap/treemap";

export function TreemapExample() {
  return (
    <Treemap label="Takings" colorLabel="Growth" formatColor={(value) => `+${value}%`} data={{ id: "all", label: "Everything", children: [{ id: "bread", label: "Bread", children: [{ id: "rye", label: "Rye", value: 18400, color: 24 }, { id: "white", label: "White", value: 12350, color: 9 }] }, { id: "sweet", label: "Sweet", children: [{ id: "pastry", label: "Pastry", value: 14120, color: 28 }, { id: "cakes", label: "Cakes", value: 7200, color: 15 }] }] }} />
  );
}
