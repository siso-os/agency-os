"use client";
import { ExpandingSearch } from "../arc/expanding-search/expanding-search";

export function ExpandingSearchExample() {
  return (
    <ExpandingSearch label="Find an order or a customer" items={[{ id: "o1", title: "Order 1042", group: "Orders", meta: "Today" }, { id: "c1", title: "Harbour Hotel", group: "Customers", keywords: ["trade"] }]} onSelect={() => {}} />
  );
}
