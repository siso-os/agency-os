"use client";
import { LikertChart } from "../charts/likert-chart";

const data = ([["Easy to book", 3, 6, 14, 41, 36], ["Friendly", 1, 3, 9, 35, 52], ["Good value", 8, 17, 28, 31, 16], ["On time", 5, 12, 19, 38, 26]] as const).map(([says, a, b, c, d, e]) => ({ says, a, b, c, d, e }));

export function LikertChartExample() {
  return <LikertChart data={data} label="says" responses={["a", "b", "c", "d", "e"]} responseLabels={["Not at all", "Not really", "Neither", "Yes", "Very much"]} sort="net" title="People love the staff, less so the price" subtitle="412 answers in November" />;
}
