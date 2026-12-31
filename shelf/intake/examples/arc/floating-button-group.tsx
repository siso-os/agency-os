"use client";
import { useState } from "react";
import { Link2, MessageCircle, Play, Redo2, Undo2 } from "lucide-react";
import { FloatingButtonGroup } from "../arc/floating-button-group/floating-button-group";

export function FloatingButtonGroupExample() {
  const [on, setOn] = useState(false);
  return (
    <FloatingButtonGroup label="Plan actions" variant="floating" items={[{ id: "undo", label: "Undo", icon: <Undo2 />, iconOnly: true, shortcut: "⌘Z", onSelect: () => {} }, { id: "redo", label: "Redo", icon: <Redo2 />, iconOnly: true, shortcut: "⇧⌘Z", disabled: true, onSelect: () => {} }, { type: "separator" }, { id: "comment", label: "Comment", icon: <MessageCircle />, iconOnly: true, shortcut: "C" }, { id: "share", label: "Share", icon: <Link2 />, iconOnly: true, onSelect: () => {} }, { type: "separator" }, { id: "present", label: on ? "Stop" : "Present", reserveLabels: ["Present", "Stop"], icon: <Play />, pressed: on, onSelect: () => setOn(!on) }]} />
  );
}
