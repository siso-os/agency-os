"use client";
import { CommandPalette } from "../arc/command-palette/command-palette";

export function CommandPaletteExample() {
  return (
    <CommandPalette items={[{ id: "new", label: "New order", group: "Make", shortcut: "N" }, { id: "invite", label: "Invite someone", group: "People", keywords: ["member"] }, { id: "stock", label: "Count the stock", description: "Flour, butter, boxes" }]} onSelect={() => {}} onClose={() => {}} />
  );
}
