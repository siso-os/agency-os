"use client";
import { UsageMeter } from "../ui/usage-meter";

export function UsageMeterExample() {
  return <UsageMeter label="Storage" description="Photos, papers and videos" max={100} unit="GB" segments={[{ label: "Photos", value: 41 }, { label: "Videos", value: 22 }, { label: "Papers", value: 9 }]} showValue showLegend className="max-w-lg" />;
}
