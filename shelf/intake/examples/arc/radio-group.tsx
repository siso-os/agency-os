"use client";
import { useState } from "react";
import { RadioGroup } from "../arc/radio-group/radio-group";

export function RadioGroupExample() {
  const [pay, setPay] = useState("card");
  return (
    <RadioGroup label="Pay by" name="pay" value={pay} onValueChange={setPay} options={[{ value: "card", label: "Card", description: "Now" }, { value: "account", label: "On account", description: "Once a month" }]} />
  );
}
