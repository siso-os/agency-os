"use client";
import { Histogram } from "../charts/histogram";

const minutes = Array.from({ length: 180 }, (_, i) => Math.round(16 + 9 * Math.abs(Math.sin(i * 12.9898) + Math.sin(i * 4.1414)) + ((i * 7) % 11)));

export function HistogramExample() {
  return <Histogram data={minutes} binWidth={4} marker="median" format={{ unit: "min" }} countLabel="Orders" title="Most orders leave in half an hour" subtitle="Minutes from order to door, last week" height={300} />;
}
