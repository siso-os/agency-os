"use client";
import { useState } from "react";
import { MorphSelect } from "../arc/morph-select/morph-select";

export function MorphSelectExample() {
  const [shop, setShop] = useState<string | null>("quay");
  return (
    <MorphSelect label="Shop" name="shop" value={shop} onValueChange={setShop} items={[{ label: "Town", options: [{ value: "quay", label: "Harbour Street", meta: "Open" }, { value: "mill", label: "Old Mill", meta: "Closed" }] }, { label: "Further out", options: [{ value: "park", label: "Kestrel Park", meta: "Open" }] }]} />
  );
}
