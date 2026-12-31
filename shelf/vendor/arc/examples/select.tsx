"use client";
import { useState } from "react";
import { Select } from "../arc/select/select";

export function SelectExample() {
  const [size, setSize] = useState("large");
  return (
    <Select label="Size" value={size} onValueChange={setSize} options={[{ value: "small", label: "Small" }, { value: "large", label: "Large" }, { value: "party", label: "For a party", disabled: true }]} />
  );
}
