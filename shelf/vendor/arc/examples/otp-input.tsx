"use client";
import { useState } from "react";
import { OtpInput } from "../arc/otp-input/otp-input";

export function OtpInputExample() {
  const [code, setCode] = useState("482");
  return <OtpInput label="The code we sent" description="Six figures, by text." value={code} onChange={setCode} />;
}
