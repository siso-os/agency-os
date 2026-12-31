"use client";
import { Search } from "lucide-react";
import { Button } from "../arc/button/button";
import { EmptyState } from "../arc/empty-state/empty-state";

export function EmptyStateExample() {
  return (
    <EmptyState icon={<Search size={24} />} title="No orders like that" description="Try fewer words, or clear the filters." action={<Button variant="secondary">Clear the filters</Button>} />
  );
}
