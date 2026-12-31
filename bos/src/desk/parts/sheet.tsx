// origin: kit build. The desk's sheet is the part (../../parts/sheet.tsx) with a region of its own for a refusal: a role
// refused inside a drawer is told there, once, and the page behind keeps its own.
import { Sheet as PartSheet, type SheetProps } from '../../parts/sheet.tsx'
import { RefusalRegion } from '../screen/refusal.tsx'

export type { SheetProps }
export function Sheet({ children, ...sheet }: SheetProps) {
  return <PartSheet {...sheet}><RefusalRegion>{children}</RefusalRegion></PartSheet>
}
