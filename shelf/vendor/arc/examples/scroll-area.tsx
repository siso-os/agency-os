"use client";
import { ScrollArea } from "../arc/scroll-area/scroll-area";

export function ScrollAreaExample() {
  return (
    <ScrollArea maxHeight={240} label="Orders today"><ul style={{ display: "grid", gap: 10, margin: 0, padding: 4, listStyle: "none" }}>{Array.from({ length: 24 }, (_, i) => <li key={i}>Order {1042 + i}, collect by {String(7 + (i % 9)).padStart(2, "0")}:30</li>)}</ul></ScrollArea>
  );
}
