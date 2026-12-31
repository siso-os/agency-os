// origin: own build. Workspace lists suspend while loading. A disconnected source may still have stale rows.
import { WorkEnds, type WorkEndsProps } from '@siso-blocks/bos/cards'
import { useBox, useHouse } from './box.ts'
import { useQuietSince } from './reading.ts'

type Ready = Extract<WorkEndsProps, { line: string }>

export function ListEnd(props: Omit<Ready, 'pictures' | 'complete'>) {
  const box = useBox(), house = useHouse(), since = useQuietSince()
  if (since !== null) return <WorkEnds place={props.place} small={!!props.small} state="error" lang={house.lang === 'vi' ? 'vi' : 'en'} retry={() => box.source.line?.again()} />
  return <WorkEnds {...props} pictures={house.icons !== 'line'} complete />
}
