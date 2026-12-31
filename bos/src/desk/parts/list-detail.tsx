// origin: kit build. The desk's list and detail is the part (../../parts/list-detail.tsx); what stands in the detail has
// a region of its own for a refusal, as in the desk's sheet.
import type { ComponentProps } from 'react'
import { ListDetail as PartListDetail } from '../../parts/list-detail.tsx'
import { RefusalRegion } from '../screen/refusal.tsx'

export { PickList, useSideBySide, type PickRow } from '../../parts/list-detail.tsx'
export function ListDetail({ children, ...rest }: ComponentProps<typeof PartListDetail>) {
  return <PartListDetail {...rest}><RefusalRegion>{children}</RefusalRegion></PartListDetail>
}
