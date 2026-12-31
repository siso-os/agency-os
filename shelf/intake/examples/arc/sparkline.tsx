"use client";
import { Sparkline } from "../arc/sparkline/sparkline";

export function SparklineExample() {
  return (
    <Sparkline label="Orders" data={[12, 18, 15, 22, 30, 27, 34]} labels={["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]} value="34" change="+26%" tone="success" />
  );
}
