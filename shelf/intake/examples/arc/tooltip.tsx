"use client";
import { Archive } from "lucide-react";
import { Button } from "../arc/button/button";
import { Tooltip } from "../arc/tooltip/tooltip";

export function TooltipExample() {
  return <Tooltip content="File it away"><Button variant="secondary" aria-label="File it away"><Archive size={16} /></Button></Tooltip>;
}
