"use client";
import { Progress } from "../arc/progress/progress";

export function ProgressExample() {
  return <Progress label="Packing Friday’s orders" value={42} max={61} showValue />;
}
