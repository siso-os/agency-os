// origin: siso build. The kit's ConfirmDialog, drawn only while it is open. A question asked from inside an open Drawer is
// drawn inside that drawer (the kit's hostDialog), and most screens close the drawer as soon as the answer is saved.
// The kit then still waited for its closing animation in a box that was already gone: an empty question stayed over the
// screen, and only a reload took it away (found approving a supplier match on /m/tonncc). Drawn this way the
// question goes with the answer. Goes when the release does the same (docs/BLOCKS-PIN.md).
// Test: bos/test/confirm-closes.test.ts.
import type { ComponentProps } from 'react'
import { ConfirmDialog as KitConfirmDialog } from '@siso-blocks/ui'

export function ConfirmDialog(props: ComponentProps<typeof KitConfirmDialog>) {
  return props.open ? <KitConfirmDialog {...props} /> : null
}
