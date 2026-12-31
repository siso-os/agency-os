"use client";
import { useState } from "react";
import { ShortcutRecorder } from "../arc/shortcut-recorder/shortcut-recorder";

export function ShortcutRecorderExample() {
  const [keys, setKeys] = useState<string | null>("mod+k");
  return (
    <ShortcutRecorder label="Open search" value={keys} onValueChange={setKeys} resetValue="mod+k" bindings={[{ shortcut: "mod+p", label: "Print" }]} />
  );
}
