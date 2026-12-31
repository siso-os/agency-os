"use client";
import { Gauge } from "../dashral/gauge";

export function GaugeExample() {
  return <Gauge value={72} label="Kitchen load" size={220} />;
}
