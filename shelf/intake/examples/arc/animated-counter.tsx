"use client";
import { AnimatedCounter } from "../arc/animated-counter/animated-counter";

export function AnimatedCounterExample() {
  return <p style={{ fontSize: 44, fontWeight: 650 }}><AnimatedCounter label="Raised" value={12480} prefix="£" animateOnView /></p>;
}
