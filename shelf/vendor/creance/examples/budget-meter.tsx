"use client";
import { BudgetMeter } from "../creance/budget-meter/BudgetMeter";

export function BudgetMeterExample() {
  return <BudgetMeter used={148000} limit={200000} unit="tokens" label="Assistant this month" />;
}
