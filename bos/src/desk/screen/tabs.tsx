// origin: siso build. The kit's Tabs, with the open tab in sight. On a phone the row of tabs scrolls sideways, and the kit
// leaves it where it was: a tab opened by a link, by the "…" or by a tap on its half-cut name stayed half behind the
// row's faded edge, so a person could not read which part they were in. Here the row brings the open tab to its middle
// (the row alone, never the page). Goes when the release does the same (docs/BLOCKS-PIN.md).
// Test: bos/test/tabs-in-sight.test.ts.
import { useId, type ComponentProps } from 'react'
import { Tabs as KitTabs } from '@siso-blocks/ui'
import { useTabInSight } from './use-tab-in-sight.ts'

export { rowScroll } from './use-tab-in-sight.ts'

export function Tabs(props: ComponentProps<typeof KitTabs>) {
  const id = useId()
  useTabInSight(id, props.value ?? props.defaultValue, props.items.length)
  // One part alone is not a choice: its row is not drawn (./dense.css), the panel keeps its name for a screen reader.
  return <KitTabs {...props} data-tabs-row={id} data-one={props.items.length === 1 || undefined} />
}
