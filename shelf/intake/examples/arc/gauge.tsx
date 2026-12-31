"use client";
import { Gauge } from "../arc/gauge/gauge";

export function GaugeExample() {
  return (
    <Gauge label="Oven time used today" value={72} detail="9 of 12.5 hours" thresholds={[{ from: 0, tone: "success", label: "Room for more" }, { from: 70, tone: "warning", label: "Filling up" }, { from: 90, tone: "danger", label: "Full" }]} />
  );
}
