"use client";
import { useState } from "react";
import { NumberField } from "../arc/number-field/number-field";

export function NumberFieldExample() {
  const [count, setCount] = useState(24);
  return (
    <NumberField label="How many" value={count} onValueChange={setCount} min={1} max={500} suffix={(n) => (n === 1 ? " loaf" : " loaves")} scrub />
  );
}
