"use client";
import { MetricCard } from "../arc/metric-card/metric-card";

export function MetricCardExample() {
  return <MetricCard label="Orders ready on time" value={99.2} suffix="%" context="Last 30 days" change="+0.4%" />;
}
