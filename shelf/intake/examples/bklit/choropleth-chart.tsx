"use client";
import type { FeatureCollection, Geometry } from "geojson";
import { feature } from "topojson-client";
import world from "world-atlas/countries-110m.json";
import { ChoroplethChart } from "../charts/choropleth/choropleth-chart";
import { ChoroplethFeatureComponent, ChoroplethTooltip } from "../charts/choropleth";

const topology = world as unknown as Parameters<typeof feature>[0];
const countries = feature(topology, topology.objects.countries!) as unknown as FeatureCollection<Geometry, { name: string }>;
const orders: Record<string, number> = { "United Kingdom": 820, France: 410, Germany: 372, Spain: 190, Italy: 168, Ireland: 144, "United States of America": 655, Canada: 210, Australia: 188, Vietnam: 260, Japan: 121, Brazil: 74, India: 96 };
const shade = (n = 0) => (n ? `color-mix(in oklab, var(--chart-1) ${30 + Math.min(70, n / 10)}%, var(--sys-surface))` : "var(--chart-scale-01)");

export function ChoroplethChartExample() {
  return (
    <ChoroplethChart data={countries}>
      <ChoroplethFeatureComponent getFeatureColor={(one) => shade(orders[String(one.properties?.name)])} stroke="var(--sys-surface)" />
      <ChoroplethTooltip getFeatureValue={(one) => orders[String(one.properties?.name)]} valueLabel="Orders" />
    </ChoroplethChart>
  );
}
