"use client";
import { Alert } from "../arc/alert/alert";

export function AlertExample() {
  return <Alert tone="warning" title="The card on file runs out soon" onDismiss={() => {}}>Change it before 1 March, so nothing stops.</Alert>;
}
