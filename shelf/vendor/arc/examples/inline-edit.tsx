"use client";
import { useState } from "react";
import InlineEdit from "../arc/inline-edit/inline-edit";

export function InlineEditExample() {
  const [name, setName] = useState("Harbour Street Bakery");
  return <InlineEdit label="Shop name" value={name} onSave={setName} variant="title" as="h2" />;
}
