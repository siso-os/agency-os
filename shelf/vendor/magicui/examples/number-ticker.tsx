"use client";
import { NumberTicker } from "../ui/number-ticker";

export function NumberTickerExample() {
  return <p className="text-4xl font-semibold">£<NumberTicker value={48210} /></p>;
}
