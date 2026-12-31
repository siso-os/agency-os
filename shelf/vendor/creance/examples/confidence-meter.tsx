"use client";
import { ConfidenceMeter } from "../creance/confidence-meter/ConfidenceMeter";

export function ConfidenceMeterExample() {
  return <ConfidenceMeter low="likely" high="very-likely" title="Will this order arrive on Friday?" agentName="The assistant" reasons={["The courier has collected it", "Two of the last three were on time", "Snow is forecast on the A64"]} />;
}
