"use client";
import { useState } from "react";
import { DatePicker } from "../arc/date-picker/date-picker";

export function DatePickerExample() {
  const [day, setDay] = useState<Date | undefined>(new Date(2026, 11, 24));
  return <DatePicker label="Collect on" value={day} onChange={setDay} showToday />;
}
