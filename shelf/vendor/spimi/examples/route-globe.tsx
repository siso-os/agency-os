"use client";
import { RouteGlobe } from "../spimi/route-globe/route-globe";

export function RouteGlobeExample() {
  return <div style={{ width: "min(100%, 420px)", aspectRatio: 1 }}><RouteGlobe hubs={[[53.8, -1.55], [51.5, -.12]]} origins={[[21.03, 105.85], [40.71, -74], [-33.87, 151.21], [35.68, 139.69], [-23.55, -46.63], [1.35, 103.82]]} center={[35, 20]} style={{ width: "100%", height: "100%" }} /></div>;
}
