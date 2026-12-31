"use client";
import { SavedViews } from "../ui/saved-views";

export function SavedViewsExample() {
  return <SavedViews defaultViews={[{ id: "all", name: "All orders", isDefault: true }, { id: "late", name: "Late" }, { id: "big", name: "Over £500" }, { id: "mine", name: "Mine" }]} defaultActiveId="late" />;
}
