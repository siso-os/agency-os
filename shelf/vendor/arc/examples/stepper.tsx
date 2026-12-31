"use client";
import { useState } from "react";
import { Stepper } from "../arc/stepper/stepper";

export function StepperExample() {
  const [step, setStep] = useState(1);
  return (
    <Stepper current={step} onStepSelect={setStep} steps={[{ id: "basket", label: "Basket" }, { id: "when", label: "When", description: "A day and a time" }, { id: "pay", label: "Pay" }]} />
  );
}
