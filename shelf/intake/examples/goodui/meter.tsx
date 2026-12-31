"use client";
import { Meter } from "../goodui/meter";

export function MeterExample() {
  return <Meter label="Text messages" value={842} max={1000} warnAt={0.8} dangerAt={0.95} unit="sent" hint="Starts again on 1 January" />;
}
