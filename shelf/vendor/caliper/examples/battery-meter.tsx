"use client";
import { BatteryMeter } from "../ui/battery-meter";

export function BatteryMeterExample() {
  return <BatteryMeter level={64} label="Card reader" showValue />;
}
