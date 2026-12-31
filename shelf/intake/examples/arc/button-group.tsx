"use client";
import { Archive, CopyPlus, Link, Pin, Trash2 } from "lucide-react";
import { ButtonGroup } from "../arc/button-group/button-group";

export function ButtonGroupExample() {
  return (
    <ButtonGroup label="Order actions" items={[{ id: "share", label: "Share", icon: <Link />, onSelect: () => {} }, { id: "again", label: "Order again", icon: <CopyPlus />, onSelect: () => {} }, { id: "file", label: "File away", icon: <Archive />, onSelect: () => {} }]} menu={{ label: "More actions", items: [{ id: "pin", label: "Pin to the top", icon: <Pin />, onSelect: () => {} }, { id: "delete", label: "Delete", icon: <Trash2 />, destructive: true, onSelect: () => {} }] }} />
  );
}
