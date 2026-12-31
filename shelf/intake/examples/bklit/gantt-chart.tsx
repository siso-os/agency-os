"use client";
import { GanttAxis, GanttBars, GanttChart, GanttDependencies, GanttGrid, GanttLabels, GanttToday, GanttTooltip } from "../charts/gantt";

const day = (n: number) => new Date(2026, 11, n);
const jobs = [
  { id: "measure", name: "Measure up", start: day(1), end: day(3), progress: 1 },
  { id: "design", name: "Draw the design", start: day(3), end: day(8), progress: 1, dependencies: ["measure"] },
  { id: "order", name: "Order the oak", start: day(8), end: day(10), progress: 0.6, dependencies: ["design"] },
  { id: "cut", name: "Cut and join", start: day(12), end: day(18), progress: 0.2, dependencies: ["order"] },
  { id: "finish", name: "Oil and finish", start: day(18), end: day(21), dependencies: ["cut"] },
  { id: "fit", name: "Fit on site", start: day(22), end: day(23), dependencies: ["finish"] },
];

export function GanttChartExample() {
  return (
    <GanttChart config={{ default: { label: "Work", color: "var(--chart-1)" } }} data={jobs} today={day(1)}>
      <GanttLabels />
      <GanttGrid />
      <GanttDependencies />
      <GanttBars />
      <GanttToday />
      <GanttAxis />
      <GanttTooltip />
    </GanttChart>
  );
}
