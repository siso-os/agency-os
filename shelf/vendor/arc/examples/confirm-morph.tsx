"use client";
import { Trash2 } from "lucide-react";
import { ConfirmMorph } from "../arc/confirm-morph/confirm-morph";

export function ConfirmMorphExample() {
  return (
    <ConfirmMorph label="Delete the drafts" icon={<Trash2 size={16} strokeWidth={1.75} />} prompt="Delete 3 drafts?" confirmMode="hold" onConfirm={() => {}} onUndo={() => {}} />
  );
}
