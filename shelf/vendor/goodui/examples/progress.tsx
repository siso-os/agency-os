"use client";
import { Progress } from "../goodui/progress";

export function ProgressExample() {
  return <div className="grid gap-6"><Progress label="Bringing in customers" value={64} showValue /><Progress label="Setting up" variant="steps" steps={5} value={3} max={5} showValue /></div>;
}
