"use client";
import { useState } from "react";
import { Combobox } from "../arc/combobox/combobox";

export function ComboboxExample() {
  const [shop, setShop] = useState("quay");
  return (
    <Combobox label="Shop" options={[{ value: "quay", label: "Harbour Street" }, { value: "mill", label: "Old Mill", keywords: ["river"] }, { value: "park", label: "Kestrel Park" }]} value={shop} onValueChange={setShop} />
  );
}
