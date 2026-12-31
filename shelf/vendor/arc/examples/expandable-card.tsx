"use client";
import { ExpandableCard } from "../arc/expandable-card/expandable-card";

export function ExpandableCardExample() {
  return (
    <ExpandableCard title="Friday’s order" description="Collect before 07:30" width={360} expandedWidth={560}><ul><li>24 rye loaves</li><li>60 croissants</li><li>2 cakes, one without nuts</li></ul></ExpandableCard>
  );
}
