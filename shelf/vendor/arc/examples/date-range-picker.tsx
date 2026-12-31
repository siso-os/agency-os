"use client";
import { useState, type ComponentProps } from "react";
import { DateRangePicker } from "../arc/date-range-picker/date-range-picker";

export function DateRangePickerExample() {
  const [range, setRange] = useState<ComponentProps<typeof DateRangePicker>["value"]>(null);
  return <DateRangePicker label="Show" value={range} onChange={setRange} weekStartsOn={1} />;
}
