"use client";
import { ActionButton } from "../arc/action-button/action-button";
import { wait } from "./wait";

export function ActionButtonExample() {
  return (
    <ActionButton label="Publish the menu" pendingLabel="Publishing" successLabel="Published" onAction={() => wait(1200)} />
  );
}
