"use client";
import { SparklineDraw } from "../goodui/sparkline-draw";

export function SparklineDrawExample() {
  return <SparklineDraw data={[12, 14, 13, 17, 19, 18, 23, 26, 24, 29, 33, 31, 38]} height={72} area endDot tooltip />;
}
