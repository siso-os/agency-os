"use client";
import { AreaSparkline, BarSparkline, LineSparkline } from "../charts/sparkline";

const week = [12, 18, 14, 22, 27, 24, 31, 29, 36, 33, 41, 38].map((value, i) => ({ value, i }));

export function SparklineExample() {
  return (
    <div className="flex flex-wrap gap-6">
      <LineSparkline data={week} dataKey="value" width={180} height={48} color="var(--chart-1)" endDot aria-label="Orders, rising" />
      <AreaSparkline data={week} dataKey="value" width={180} height={48} color="var(--chart-2)" aria-label="Visitors, rising" />
      <BarSparkline data={week} dataKey="value" width={180} height={48} color="var(--chart-3)" aria-label="Calls, rising" />
    </div>
  );
}
