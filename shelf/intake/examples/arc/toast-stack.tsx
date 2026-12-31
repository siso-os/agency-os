"use client";
import { Button } from "../arc/button/button";
import { ToastStack, ToastStackProvider, useToastStack } from "../arc/toast-stack/toast-stack";
import { wait } from "./wait";

function Send() { const { toast, update } = useToastStack(); return <Button variant="secondary" onClick={async () => { const id = toast({ type: "loading", title: "Sending the invoice" }); await wait(1400); update(id, { type: "success", title: "Invoice sent" }); }}>Send the invoice</Button>; }

export function ToastStackExample() {
  return <ToastStackProvider><Send /><ToastStack /></ToastStackProvider>;
}
