"use client";
import { useState } from "react";
import { Input } from "../arc/input/input";

export function InputExample() {
  const [email, setEmail] = useState("");
  return (
    <Input label="Email" type="email" value={email} onChange={(event) => setEmail(event.target.value)} description="Only for receipts." error={email && !email.includes("@") ? "That is not a whole address yet" : undefined} />
  );
}
