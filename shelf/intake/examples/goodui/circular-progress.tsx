"use client";
import { CircularProgress } from "../goodui/circular-progress";

export function CircularProgressExample() {
  return <CircularProgress value={72} size={140} label="72%" sublabel="of the goal" aria-label="72% of the goal" />;
}
