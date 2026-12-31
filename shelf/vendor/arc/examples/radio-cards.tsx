"use client";
import { RadioCards } from "../arc/radio-cards/radio-cards";

export function RadioCardsExample() {
  return (
    <RadioCards aria-label="How you get it" name="how" layout="list" defaultValue="collect" options={[{ value: "collect", label: "Collect it", description: "From six in the morning", meta: "Free" }, { value: "bring", label: "Bring it to me", description: "Before seven", meta: "£3" }, { value: "sunday", label: "On a Sunday", meta: "£6", disabled: true, disabledReason: "The van rests on Sundays" }]} />
  );
}
