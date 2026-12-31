"use client";
import { useState } from "react";
import { Button } from "../arc/button/button";
import { SlotText } from "../arc/slot-text/slot-text";

export function SlotTextExample() {
  const [taken, setTaken] = useState(4280);
  return (
    <div style={{ display: "grid", gap: 14, justifyItems: "start" }}><span style={{ fontSize: 40, fontWeight: 650 }}><SlotText value={taken} format={(value) => `£${Number(value).toLocaleString("en-GB")}`} /></span><Button variant="secondary" onClick={() => setTaken(taken + 137)}>One more order</Button></div>
  );
}
