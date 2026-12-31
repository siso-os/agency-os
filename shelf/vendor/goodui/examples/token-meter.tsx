"use client";
import { TokenMeter } from "../goodui/token-meter";

export function TokenMeterExample() {
  return <TokenMeter label="Assistant" used={148000} max={200000} showRemaining warnAt={0.7} dangerAt={0.9} />;
}
