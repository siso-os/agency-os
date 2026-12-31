"use client";
import { CopyButton } from "../arc/copy-button/copy-button";

export function CopyButtonExample() {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10 }}><code>HARBOUR-1042</code><CopyButton value="HARBOUR-1042" label="Copy the code" iconOnly /></div>
  );
}
