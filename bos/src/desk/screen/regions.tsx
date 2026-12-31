// origin: siso build. The released kit's Drawer and TabPanel (@siso-blocks/ui), each a refusal
// region (./refusal.tsx RefusalRegion): a refusal inside a drawer or a tab refuses that drawer or tab, is said there
// once, and never hides the page behind it or the tab bar above it. Without this, one refused read in a drawer blanked
// the page while the drawer was open, and a refused tab took the tab bar with it, so nobody could go back to the list
// tab (the review of walk slice 3, bos/test/refusal.test.ts). Everything else is the kit's part, unchanged.
// Exported from ../index.ts in place of the release's ("a named export here wins over the release's").
import { useRef, type ComponentProps } from 'react'
import { Drawer as KitDrawer, TabPanel as KitTabPanel } from '@siso-blocks/ui'
import { heldEnter } from '../../parts/start-in.ts'
import { RefusalRegion } from './refusal.tsx'
import { useDrawerStart } from './use-drawer-start.ts'

/** The kit's drawer opens with the cursor on its "×", so the Enter after it shut it again: here the first field has it, or
 *  the main button (../parts/start-in.ts). */
export function Drawer({ children, ...rest }: ComponentProps<typeof KitDrawer>) {
  const inside = useRef<HTMLSpanElement>(null)
  useDrawerStart(inside, rest.open)
  return <KitDrawer {...rest}><span ref={inside} hidden /><div className="contents" onKeyDown={heldEnter}><RefusalRegion>{children}</RefusalRegion></div></KitDrawer>
}

export function TabPanel({ children, ...rest }: ComponentProps<typeof KitTabPanel>) {
  return <KitTabPanel {...rest}><RefusalRegion>{children}</RefusalRegion></KitTabPanel>
}
