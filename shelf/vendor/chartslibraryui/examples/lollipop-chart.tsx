"use client";
import { LollipopChart } from "../charts/lollipop-chart";

const data = ([["Ana", 96], ["Marcus", 91], ["Priya", 88], ["Jonah", 74], ["Lena", 69]] as const).map(([who, score]) => ({ who, score }));

export function LollipopChartExample() {
  return <LollipopChart data={data} label="who" value="score" format={{ unit: "%" }} sort="desc" reference={{ value: 80, label: "Goal" }} title="Three of five are past the goal" subtitle="Calls answered in time" height={260} />;
}
