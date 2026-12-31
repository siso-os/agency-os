"use client";
import { useState } from "react";
import { Calendar } from "../arc/calendar/calendar";

export function CalendarExample() {
  const [date, setDate] = useState<Date | undefined>(new Date(2026, 11, 24));
  return <Calendar value={date} onChange={setDate} disabledDates={(day) => day.getDay() === 0} showToday />;
}
