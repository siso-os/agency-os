"use client";
import { useState } from "react";
import { Countdown } from "../arc/countdown/countdown";

export function CountdownExample() {
  const [at] = useState(() => new Date(Date.now() + 1000 * 60 * 60 * 52).toISOString());
  return <Countdown target={at} label="The new shop opens in" />;
}
