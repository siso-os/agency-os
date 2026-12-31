"use client";
import { ResizablePanel, ResizablePanels } from "../arc/resizable-panels/resizable-panels";

export function ResizablePanelsExample() {
  return (
    <div style={{ height: 320 }}><ResizablePanels label="Orders"><ResizablePanel id="list" label="List" defaultSize={34} minSize={140} collapsible><div style={{ padding: 16 }}>Order 1042<br />Order 1043<br />Order 1044</div></ResizablePanel><ResizablePanel id="one" label="Order" defaultSize={66}><div style={{ padding: 16 }}>24 rye loaves, 60 croissants and 2 cakes.</div></ResizablePanel></ResizablePanels></div>
  );
}
