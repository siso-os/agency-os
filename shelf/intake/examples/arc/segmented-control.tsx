"use client";
import { useState } from "react";
import SegmentedControl from "../arc/segmented-control/segmented-control";

export function SegmentedControlExample() {
  const [range, setRange] = useState("week");
  return (
    <SegmentedControl label="Show" value={range} onValueChange={setRange} options={[{ value: "day", label: "Day" }, { value: "week", label: "Week" }, { value: "month", label: "Month" }]} />
  );
}
