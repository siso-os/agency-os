"use client";
import { Gauge } from "../goodui/gauge";

export function GaugeExample() {
  return <Gauge value={72} label="Kitchen load" bands={[{ from: 0, to: 60, tone: "success", label: "Calm" }, { from: 60, to: 85, tone: "warning", label: "Busy" }, { from: 85, to: 100, tone: "danger", label: "Full" }]} size={240} />;
}
