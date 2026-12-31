"use client";
import { RadialProgress } from "../goodui/radial-progress";

export function RadialProgressExample() {
  return <RadialProgress title="Goals" rings={[{ label: "Sales", value: 84 }, { label: "Reviews", value: 41, max: 50 }, { label: "New members", value: 26, max: 60 }]} />;
}
