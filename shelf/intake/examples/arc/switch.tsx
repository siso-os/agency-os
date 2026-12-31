"use client";
import { useState } from "react";
import { Switch } from "../arc/switch/switch";

export function SwitchExample() {
  const [on, setOn] = useState(true);
  return <Switch label="Take orders online" checked={on} onCheckedChange={setOn} />;
}
