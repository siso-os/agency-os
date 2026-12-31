"use client";
import { useState } from "react";
import { MultiSelect } from "../arc/multi-select/multi-select";

export function MultiSelectExample() {
  const [chosen, setChosen] = useState<string[]>(["nuts"]);
  return (
    <MultiSelect label="Leave out" value={chosen} onValueChange={setChosen} options={[{ value: "nuts", label: "Nuts" }, { value: "milk", label: "Milk" }, { value: "egg", label: "Egg" }, { value: "sesame", label: "Sesame" }]} />
  );
}
