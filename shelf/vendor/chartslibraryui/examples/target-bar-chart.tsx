"use client";
import { TargetBarChart } from "../charts/target-bar-chart";

const data = ([["Ana", 98400, 90000], ["Marcus", 131200, 120000], ["Priya", 112700, 120000], ["Jonah", 67500, 90000]] as const).map(([who, sold, goal]) => ({ who, sold, goal }));

export function TargetBarChartExample() {
  return <TargetBarChart data={data} x="who" actual="sold" target="goal" actualLabel="Sold" targetLabel="Goal" format={{ kind: "currency", currency: "GBP" }} title="Two are past their goal" subtitle="Sales this quarter" height={260} />;
}
