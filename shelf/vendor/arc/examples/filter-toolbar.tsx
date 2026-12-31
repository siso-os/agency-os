"use client";
import { useState, type ComponentProps } from "react";
import { FilterToolbar } from "../arc/filter-toolbar/filter-toolbar";

const fields = [{ id: "status", label: "Status", options: ["Open", "Packed", "Collected"] }, { id: "who", label: "Taken by", options: ["Maya", "Leo"] }];

export function FilterToolbarExample() {
  const [filters, setFilters] = useState<ComponentProps<typeof FilterToolbar>["filters"]>([{ id: "status", label: "Status", value: "Open" }]);
  return (
    <FilterToolbar filters={filters} onRemove={(id) => setFilters((all) => all.filter((one) => one.id !== id))} onClearAll={() => setFilters([])} addFilter={{ fields, onAdd: (chip) => setFilters((all) => [...all.filter((one) => one.id !== chip.id), chip]) }} />
  );
}
