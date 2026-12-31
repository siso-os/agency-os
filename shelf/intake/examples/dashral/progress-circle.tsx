"use client";
import { ProgressCircle } from "../dashral/progress-circle";

export function ProgressCircleExample() {
  return <div className="flex items-center gap-6"><ProgressCircle value={72} size={96} thickness={8} showValue aria-label="Sales goal" /><ProgressCircle value={41} size={96} thickness={8} showValue color="success" aria-label="Reviews goal" /><ProgressCircle value={88} size={96} thickness={8} showValue color="warning" aria-label="Storage used" /></div>;
}
