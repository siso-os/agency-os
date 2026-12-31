"use client";
import { SunburstChart } from "../charts/sunburst-chart";

const data = ([["Drinks", "Coffee", 9200], ["Drinks", "Tea", 3100], ["Drinks", "Juice", 1900], ["Food", "Lunch", 7400], ["Food", "Cakes", 4800], ["Food", "Breakfast", 3600], ["Gifts", "Beans", 2100], ["Gifts", "Mugs", 900]] as const).map(([group, line, taken]) => ({ group, line, taken }));

export function SunburstChartExample() {
  return <SunburstChart data={data} levels={["group", "line"]} value="taken" format={{ kind: "currency", currency: "GBP" }} centerLabel="Taken" title="Coffee brings in more than all the food" height={340} />;
}
