"use client";
import { useState } from "react";
import { Checkbox } from "../arc/checkbox/checkbox";

export function CheckboxExample() {
  const [on, setOn] = useState(true);
  return (
    <Checkbox label="Text me when it is ready" description="One message, on the day." checked={on} onCheckedChange={(next) => setOn(next === true)} />
  );
}
