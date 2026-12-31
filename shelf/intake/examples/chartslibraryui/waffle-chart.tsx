"use client";
import { WaffleChart } from "../charts/waffle-chart";

const data = ([["Came back", 46], ["Came once", 31], ["Never came", 14]] as const).map(([who, share]) => ({ who, share }));

export function WaffleChartExample() {
  return <WaffleChart data={data} label="who" value="share" total={100} remainderLabel="Not known" title="Nearly half come back" subtitle="Of every 100 people who joined" />;
}
