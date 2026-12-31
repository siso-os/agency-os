"use client";
import { HorizontalBarChart } from "../charts/horizontal-bar-chart";

const data = ([["Flat white", 1840], ["Croissant", 1310], ["Toastie", 960], ["Carrot cake", 720], ["Iced latte", 610], ["Soup", 380]] as const).map(([item, sold]) => ({ item, sold }));

export function HorizontalBarChartExample() {
  return <HorizontalBarChart data={data} x="item" y="sold" label="Sold" sort="desc" highlight="Flat white" title="One in three buys a flat white" subtitle="Sold in November" height={300} />;
}
