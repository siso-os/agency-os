"use client";
import { useState } from "react";
import { Button } from "../arc/button/button";
import { TextMorph } from "../arc/text-morph/text-morph";

export function TextMorphExample() {
  const [at, setAt] = useState(0);
  return (
    <Button variant="secondary" onClick={() => setAt((at + 1) % 3)}><TextMorph>{["Send the order", "Sending the order", "Order sent"][at]!}</TextMorph></Button>
  );
}
