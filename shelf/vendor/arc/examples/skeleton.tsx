"use client";
import { Skeleton } from "../arc/skeleton/skeleton";

export function SkeletonExample() {
  return <div style={{ maxWidth: 360 }}><Skeleton avatar lines={3} loading>{null}</Skeleton></div>;
}
