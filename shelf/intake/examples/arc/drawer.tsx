"use client";
import { Button } from "../arc/button/button";
import { Drawer, DrawerClose, DrawerContent, DrawerTrigger } from "../arc/drawer/drawer";

export function DrawerExample() {
  return (
    <Drawer><DrawerTrigger asChild><Button variant="secondary">Filters</Button></DrawerTrigger><DrawerContent title="Filters" description="Show fewer orders."><p>Late, unpaid, or waiting for stock.</p><DrawerClose asChild><Button>Show them</Button></DrawerClose></DrawerContent></Drawer>
  );
}
