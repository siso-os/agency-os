"use client";
import { Button } from "../arc/button/button";
import { BottomSheet, BottomSheetClose } from "../arc/bottom-sheet/bottom-sheet";

export function BottomSheetExample() {
  return (
    <BottomSheet trigger={<Button>Order details</Button>} title="Order 1042" description="Collect on Friday, before 07:30" detents={[0.4, 0.9]}><p>24 rye loaves, 60 croissants and 2 cakes.</p><BottomSheetClose asChild><Button variant="secondary">Done</Button></BottomSheetClose></BottomSheet>
  );
}
