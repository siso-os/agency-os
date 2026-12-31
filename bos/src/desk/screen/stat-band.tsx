// origin: siso build. The released kit's StatBand (@siso-blocks/ui), with the desk's phone default.
// The released StatBand (blocks/ui/src/stat-band) with the desk's phone default: under 640 px one compact row that
// scrolls sideways inside itself (phone 'row'), not two tiles to a row. docs/UI-STANDARD.md section 3: "Numbers in the
// glance are one compact row that scrolls sideways: StatBand phone='row'", at most 12% of the fold. The kit's default
// ('grid') put 57 of 96 staff screens' numbers over that, and 22 started their work past three quarters of the fold
// (UI lane). A page that truly needs the grid passes phone="grid". Held here until a release defaults
// to 'row' or takes a setting for it (docs/BLOCKS-PIN.md: a new gap goes in screen/<name>).
import { createElement, type ComponentProps } from 'react'
import { StatBand as KitStatBand } from '@siso-blocks/ui'

export function StatBand(props: ComponentProps<typeof KitStatBand>) {
  return createElement(KitStatBand, { ...props, phone: props.phone ?? 'row' })
}
