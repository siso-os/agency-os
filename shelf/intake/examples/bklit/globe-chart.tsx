"use client";
import type { FeatureCollection, Geometry } from "geojson";
import { feature } from "topojson-client";
import world from "world-atlas/countries-110m.json";
import { GlobeChart, GlobeFeature, GlobeGraticule, GlobeMarker, GlobeSphere, GlobeTooltip } from "../charts/globe";

const topology = world as unknown as Parameters<typeof feature>[0];
const countries = feature(topology, topology.objects.countries!) as unknown as FeatureCollection<Geometry, { name: string }>;
const shops: { label: string; at: [number, number]; orders: number }[] = [{ label: "London", at: [-0.1, 51.5], orders: 820 }, { label: "New York", at: [-74, 40.7], orders: 655 }, { label: "Hanoi", at: [105.8, 21], orders: 260 }, { label: "Sydney", at: [151.2, -33.9], orders: 188 }];

/** Drag it round; press a place to fly there. */
export function GlobeChartExample() {
  return (
    <GlobeChart data={countries} autoRotate={6} rotate={[-10, -25]} ariaLabel="Orders by city" className="mx-auto max-w-md">
      <GlobeSphere fill="var(--sys-surface-sunken)" stroke="var(--sys-line)" />
      <GlobeGraticule stroke="var(--sys-line)" />
      <GlobeFeature fill="color-mix(in oklab, var(--chart-1) 45%, var(--sys-surface))" stroke="var(--sys-surface)" />
      {shops.map((one) => <GlobeMarker key={one.label} coordinates={one.at} label={one.label} value={one.orders} />)}
      <GlobeTooltip />
    </GlobeChart>
  );
}
