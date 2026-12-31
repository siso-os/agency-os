"use client";
import { StatusPage } from "../motion/status-page";

const days = (bad: Record<number, "degraded" | "partial" | "major">) => Array.from({ length: 60 }, (_, i) => ({ date: new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10), status: bad[i] ?? ("operational" as const) }));

export function StatusPageExample() {
  return <StatusPage title="Everything is working" services={[{ id: "web", name: "Website", days: days({ 17: "major", 18: "degraded" }) }, { id: "till", name: "Till", days: days({}) }, { id: "pay", name: "Card payments", days: days({ 41: "partial" }) }]} incidents={[{ id: "i1", title: "Website was slow", impact: "minor", status: "resolved", updates: [{ id: "u1", status: "resolved", message: "Back to normal since 10:40.", at: "2026-11-18T10:52:00Z" }, { id: "u2", status: "investigating", message: "Pages are taking longer than usual to open.", at: "2026-11-18T09:55:00Z" }] }]} />;
}
