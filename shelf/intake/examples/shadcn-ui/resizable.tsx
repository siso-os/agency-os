"use client";
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from "../ui/resizable";

export function ResizableExample() {
  return <div className="h-64 overflow-hidden rounded-xl border bg-card"><ResizablePanelGroup orientation="horizontal"><ResizablePanel defaultSize="35%" minSize="20%"><p className="p-4 text-sm">Orders</p></ResizablePanel><ResizableHandle withHandle /><ResizablePanel minSize="30%"><p className="p-4 text-sm text-muted-foreground">Drag the line to make room for the one you are reading.</p></ResizablePanel></ResizablePanelGroup></div>;
}
