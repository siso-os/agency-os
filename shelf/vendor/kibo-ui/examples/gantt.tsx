"use client";
import { useState } from "react";
import { GanttFeatureItem, GanttFeatureList, GanttFeatureListGroup, GanttHeader, GanttProvider, GanttSidebar, GanttSidebarGroup, GanttSidebarItem, GanttTimeline, GanttToday } from "../kibo-ui/gantt";

const doing = { id: "doing", name: "Doing", color: "var(--chart-1)" }, next = { id: "next", name: "Next", color: "var(--chart-2)" };
/** Counted from the middle of this year, where the plan opens. */
const from = (days: number) => new Date(new Date().getFullYear(), 6, 1 + days);
const start = [{ id: "1", name: "Measure up", startAt: from(-20), endAt: from(-8), status: doing }, { id: "2", name: "Build the counter", startAt: from(-9), endAt: from(16), status: doing }, { id: "3", name: "Fit the ovens", startAt: from(12), endAt: from(30), status: next }, { id: "4", name: "Open the doors", startAt: from(34), endAt: from(40), status: next }];

export function GanttExample() {
  const [jobs, setJobs] = useState(start);
  return <div className="h-80 overflow-hidden rounded-xl border"><GanttProvider range="monthly" zoom={100}><GanttSidebar><GanttSidebarGroup name="New shop">{jobs.map((job) => <GanttSidebarItem key={job.id} feature={job} />)}</GanttSidebarGroup></GanttSidebar><GanttTimeline><GanttHeader /><GanttFeatureList><GanttFeatureListGroup>{jobs.map((job) => (<div className="flex" key={job.id}><GanttFeatureItem {...job} onMove={(id, startAt, endAt) => setJobs((was) => was.map((one) => (one.id === id && endAt ? { ...one, startAt, endAt } : one)))} /></div>))}</GanttFeatureListGroup></GanttFeatureList><GanttToday /></GanttTimeline></GanttProvider></div>;
}
