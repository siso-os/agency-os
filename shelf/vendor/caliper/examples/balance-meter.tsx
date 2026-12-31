"use client";
import { BalanceMeter } from "../ui/balance-meter";

export function BalanceMeterExample() {
  return <BalanceMeter value={-14.2} max={100} label="Till against the bank" format={(value) => `£${Math.abs(value).toFixed(2)}`} style={{ width: "min(100%, 26rem)" }} />;
}
