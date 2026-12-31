"use client";
import { useState } from "react";
import { ChipGroup } from "../arc/chip-group/chip-group";

export function ChipGroupExample() {
  const [chosen, setChosen] = useState<string[]>(["bread"]);
  return (
    <ChipGroup label="Kinds" value={chosen} onValueChange={setChosen} maxVisible={4} options={["Bread", "Pastry", "Cakes", "Savoury", "Drinks"].map((one) => ({ value: one.toLowerCase(), label: one }))} />
  );
}
