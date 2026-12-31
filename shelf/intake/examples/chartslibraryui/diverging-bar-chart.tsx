"use client";
import { DivergingBarChart } from "../charts/diverging-bar-chart";

const data = ([["Coffee", 1240], ["Cakes", 860], ["Lunch", 310], ["Gifts", -180], ["Catering", -540]] as const).map(([line, change]) => ({ line, change }));

export function DivergingBarChartExample() {
  return <DivergingBarChart data={data} x="line" y="change" label="Against last month" format={{ kind: "currency", currency: "GBP", signed: true }} title="Catering lost what lunch won" subtitle="Change in takings on last month" height={300} />;
}
