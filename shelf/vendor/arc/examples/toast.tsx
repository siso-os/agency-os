"use client";
import { useState } from "react";
import { Button } from "../arc/button/button";
import Toast from "../arc/toast/toast";

export function ToastExample() {
  const [open, setOpen] = useState(true);
  return (
    <><Button variant="secondary" onClick={() => setOpen(true)}>Save</Button><Toast open={open} onOpenChange={setOpen} title="Order saved" description="The kitchen can see it now." /></>
  );
}
