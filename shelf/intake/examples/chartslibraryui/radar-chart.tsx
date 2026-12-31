"use client";
import { RadarChart } from "../charts/radar-chart";

const data = ([["Speed", 82, 70], ["Price", 64, 78], ["Quality", 91, 72], ["Friendly", 95, 66], ["Range", 58, 84]] as const).map(([part, us, them]) => ({ part, us, them }));

export function RadarChartExample() {
  return <RadarChart data={data} axis="part" series={[{ key: "us", label: "Us" }, { key: "them", label: "The shop next door" }]} max={100} title="We win on people, they win on range" height={320} />;
}
