"use client";
import { useState } from "react";
import { Slider } from "../arc/slider/slider";

export function SliderExample() {
  const [range, setRange] = useState<[number, number]>([20, 80]);
  return (
    <Slider label="Price" value={range} onValueChange={setRange} step={5} format={(value) => `£${value}`} thumbLabels={["Lowest price", "Highest price"]} />
  );
}
