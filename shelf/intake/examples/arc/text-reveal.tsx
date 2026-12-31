"use client";
import { TextReveal } from "../arc/text-reveal/text-reveal";

export function TextRevealExample() {
  return <div style={{ fontSize: 44, fontWeight: 650, lineHeight: 1.05 }}><TextReveal as="h2" text={"Bread before\nbreakfast"} delay={0.1} /></div>;
}
