"use client";
import { Treemap } from "../goodui/treemap";

export function TreemapExample() {
  return <Treemap title="Where the money goes" height={280} data={[{ label: "Wages", value: 18400 }, { label: "Food", value: 9200 }, { label: "Rent", value: 6400 }, { label: "Power", value: 2100 }, { label: "Cards", value: 1300 }, { label: "Post", value: 700 }]} format={{ style: "currency", currency: "GBP", maximumFractionDigits: 0 }} locale="en-GB" showShare />;
}
