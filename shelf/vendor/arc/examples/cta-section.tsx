"use client";
import { CtaSection } from "../arc/blocks/cta-section/cta-section";

export function CtaSectionExample() {
  return (
    <CtaSection variant="split" title="Bread at your door by seven" description="Baked in the night, brought in the morning." primaryAction={{ label: "Start on Monday", href: "#start" }} secondaryAction={{ label: "See the bread", href: "#bread" }} points={["Change it the night before", "Skip any week", "Stop whenever you like"]} />
  );
}
