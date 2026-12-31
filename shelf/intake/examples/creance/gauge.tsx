"use client";
import { Gauge } from "../creance/gauge/Gauge";

export function GaugeExample() {
  return <Gauge value={72} label="Kitchen load" limit={85} size={180} />;
}
