"use client";
import { UsageMeter } from "../arc/usage-meter/usage-meter";

export function UsageMeterExample() {
  return (
    <UsageMeter label="Van space on Friday" unit="crates" limit={50} segments={[{ id: "hotels", label: "Hotels", value: 21 }, { id: "schools", label: "Schools", value: 14 }, { id: "homes", label: "Homes", value: 7 }]} />
  );
}
