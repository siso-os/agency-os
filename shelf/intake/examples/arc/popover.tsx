"use client";
import { Button } from "../arc/button/button";
import { Popover, PopoverContent, PopoverTrigger } from "../arc/popover/popover";

export function PopoverExample() {
  return (
    <Popover><PopoverTrigger asChild><Button variant="secondary">Share</Button></PopoverTrigger><PopoverContent><p>Anyone with the link can see this order.</p></PopoverContent></Popover>
  );
}
