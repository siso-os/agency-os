"use client";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../arc/tabs/tabs";

export function TabsExample() {
  return (
    <Tabs defaultValue="today"><TabsList aria-label="Orders"><TabsTrigger value="today">Today</TabsTrigger><TabsTrigger value="week">This week</TabsTrigger><TabsTrigger value="late">Late</TabsTrigger></TabsList><TabsContent value="today">14 orders, 3 still to pack.</TabsContent><TabsContent value="week">61 orders so far.</TabsContent><TabsContent value="late">Nothing is late.</TabsContent></Tabs>
  );
}
