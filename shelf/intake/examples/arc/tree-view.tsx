"use client";
import { TreeView } from "../arc/tree-view/tree-view";

export function TreeViewExample() {
  return (
    <TreeView nodes={[{ id: "menu", label: "Menu", children: [{ id: "bread", label: "Bread", children: [{ id: "rye", label: "Rye loaf" }, { id: "white", label: "White tin" }] }, { id: "cakes", label: "Cakes" }] }, { id: "drinks", label: "Drinks" }]} defaultExpandedIds={["menu", "bread"]} onSelect={() => {}} />
  );
}
