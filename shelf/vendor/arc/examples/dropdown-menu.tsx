"use client";
import { Copy, Pencil, Trash2 } from "lucide-react";
import { DropdownMenu } from "../arc/dropdown-menu/dropdown-menu";

export function DropdownMenuExample() {
  return (
    <DropdownMenu label="Actions" items={[{ label: "Rename", icon: <Pencil size={15} />, onSelect: () => {} }, { label: "Copy", icon: <Copy size={15} />, onSelect: () => {} }, { label: "Delete", icon: <Trash2 size={15} />, onSelect: () => {}, destructive: true, separatorBefore: true }]} />
  );
}
