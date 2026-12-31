"use client";
import { useState } from "react";
import { BillingPrice, BillingToggle } from "../arc/billing-toggle/billing-toggle";

export function BillingToggleExample() {
  const [period, setPeriod] = useState("monthly"), yearly = period === "yearly";
  return (
    <div style={{ display: "grid", gap: 20, justifyItems: "start" }}><BillingToggle value={period} onValueChange={setPeriod} options={[{ value: "monthly", label: "By the month" }, { value: "yearly", label: "By the year", badge: "20% less", activeBadge: "£48 less a year" }]} /><BillingPrice currency="£" amount={yearly ? 16 : 20} was={yearly ? 20 : undefined} period={yearly ? "a month, paid once a year" : "a month"} /></div>
  );
}
