"use client";
import { SplitButton } from "../arc/split-button/split-button";

export function SplitButtonExample() {
  return (
    <SplitButton label="Send the invoice" onClick={() => {}} actions={[{ label: "Send and mark as paid", onSelect: () => {} }, { label: "Send tomorrow morning", onSelect: () => {} }, { label: "Cancel the invoice", onSelect: () => {}, destructive: true }]} />
  );
}
