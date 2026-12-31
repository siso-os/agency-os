"use client";
import { useState } from "react";
import { SearchField } from "../arc/search-field/search-field";

export function SearchFieldExample() {
  const [words, setWords] = useState("");
  return <SearchField label="Find a customer" placeholder="A name or an email" value={words} onValueChange={setWords} />;
}
