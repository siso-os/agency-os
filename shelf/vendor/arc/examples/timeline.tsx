"use client";
import { Clock, Package, TriangleAlert } from "lucide-react";
import { Timeline } from "../arc/timeline/timeline";

export function TimelineExample() {
  return (
    <Timeline now={Date.UTC(2026, 11, 22, 9, 30)} label="What happened to this order" maxHeight={420} events={[{ id: "e1", at: "2026-12-22T09:12:00Z", actor: "Maya", title: "packed the order", meta: "24 loaves", icon: <Package /> }, { id: "e2", at: "2026-12-22T08:40:00Z", title: "The oven stopped for ten minutes", tone: "danger" as const, icon: <TriangleAlert /> }, { id: "e3", at: "2026-12-22T06:05:00Z", actor: "Leo", title: "started the dough", icon: <Clock /> }]} />
  );
}
