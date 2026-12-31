"use client";
import { Plus } from "lucide-react";
import { Button } from "../arc/button/button";

export function ButtonExample() {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}><Button>Save the order</Button><Button variant="secondary"><Plus size={16} />Add a line</Button><Button variant="secondary" loading>Sending</Button></div>
  );
}
