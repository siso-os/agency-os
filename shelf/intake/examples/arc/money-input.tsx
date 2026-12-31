"use client";
import { useState } from "react";
import { MoneyInput } from "../arc/money-input/money-input";

export function MoneyInputExample() {
  const [pence, setPence] = useState<number | null>(1500);
  return (
    <MoneyInput label="Deposit" name="deposit" value={pence} onValueChange={setPence} defaultCurrency="GBP" currencies={["GBP", "EUR"]} min={100} max={100_000} quickAdd={[5, 10, 20]} />
  );
}
