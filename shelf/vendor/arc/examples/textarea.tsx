"use client";
import { useState } from "react";
import { Textarea } from "../arc/textarea/textarea";

export function TextareaExample() {
  const [note, setNote] = useState("");
  return (
    <Textarea label="A note for the baker" rows={4} value={note} onChange={(event) => setNote(event.target.value)} description={`${280 - note.length} letters left`} />
  );
}
