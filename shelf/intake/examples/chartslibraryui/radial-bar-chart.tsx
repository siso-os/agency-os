"use client";
import { RadialBarChart } from "../charts/radial-bar-chart";

const data = ([["Sales", 84, 100], ["Reviews", 41, 50], ["New members", 26, 60]] as const).map(([goal, done, target]) => ({ goal, done, target }));

export function RadialBarChartExample() {
  return <RadialBarChart data={data} label="goal" value="done" target="target" title="New members need a push" subtitle="How far each goal has come" height={300} />;
}
