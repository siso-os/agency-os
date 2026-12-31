"use client";
import { Check } from "lucide-react";
import { Badge } from "../arc/badge/badge";

export function BadgeExample() {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}><Badge tone="success" icon={<Check size={12} />}>Paid</Badge><Badge tone="warning">Due on Friday</Badge><Badge tone="danger">Late</Badge><Badge tone="neutral">Draft</Badge></div>
  );
}
