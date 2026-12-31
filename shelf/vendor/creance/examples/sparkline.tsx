"use client";
import { Sparkline } from "../creance/sparkline/Sparkline";

const values = [12, 14, 13, 17, 19, 18, 23, 26, 24, 29, 33, 31, 38];

export function SparklineExample() {
  return <div style={{ display: "flex", flexWrap: "wrap", gap: "2rem" }}><Sparkline label="Orders" values={values} width={180} height={48} /><Sparkline label="Orders, filled" variant="area" values={values} width={180} height={48} /><Sparkline label="Orders, as bars" variant="bars" values={values} width={180} height={48} /></div>;
}
