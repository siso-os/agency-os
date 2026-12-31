"use client";
import { HoldToConfirm } from "../arc/hold-to-confirm/hold-to-confirm";

export function HoldToConfirmExample() {
  return <HoldToConfirm label="Hold to close the shop early" confirmedLabel="Closed" duration={1500} onConfirm={() => {}} />;
}
