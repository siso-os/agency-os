"use client";
import { ComparisonTable } from "../arc/blocks/comparison-table/comparison-table";

export function ComparisonTableExample() {
  return (
    <ComparisonTable title="Which suits you" description="What each way of buying gives you." columns={[{ id: "us", name: "Every day", caption: "£18 a week", highlight: true }, { id: "them", name: "Now and then", caption: "£4 a time" }]} sections={[{ id: "core", title: "What you get", rows: [{ id: "early", feature: "At the door by 7", values: { us: true, them: false } }, { id: "change", feature: "Change it the night before", values: { us: true, them: { value: "partial", note: "Weekdays" } } }, { id: "skip", feature: "Skip a week", values: { us: true, them: true } }] }]} cta={{ label: "Start on Monday", href: "#start" }} />
  );
}
