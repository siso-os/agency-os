"use client";
import { useState } from "react";
import { TimePicker } from "../arc/time-picker/time-picker";

export function TimePickerExample() {
  const [time, setTime] = useState("07:30");
  return <TimePicker label="Collect at" value={time} onChange={setTime} minuteStep={30} />;
}
