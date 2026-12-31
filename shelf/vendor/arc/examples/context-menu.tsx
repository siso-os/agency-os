"use client";
import { Copy, Trash2 } from "lucide-react";
import { ContextMenu } from "../arc/context-menu/context-menu";

export function ContextMenuExample() {
  return (
    <ContextMenu label="Actions for Order 1042" items={[{ id: "copy", label: "Copy the link", icon: <Copy size={15} />, onSelect: () => {} }, { id: "delete", label: "Delete the order", icon: <Trash2 size={15} />, destructive: true, onSelect: () => {} }]}><div style={{ padding: "34px 24px", border: "1px dashed var(--sys-line-strong)", borderRadius: 14, textAlign: "center" }}>Order 1042. Press with the right button, or hold.</div></ContextMenu>
  );
}
