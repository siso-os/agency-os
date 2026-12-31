// origin: siso build. The clients work is done for, and the one way to pick one: a row of the customers, as everywhere (`customers/who.ts`). Pages that keep something for
// one client at a time (posts, targets, rooms, files, revenue share) ask here, so none of them has a list of its own.
import { useMemo } from 'react'
import { SearchSelect } from '@siso-blocks/bos/ui'
import { buyersOf } from '../customers/who.ts'
import { useAll, useBox } from './box.ts'
import { words } from './words.ts'
import './pick.css'

export interface Client { id: string; name: string }
const useT = words({ client: 'Client', none: 'No client with that name' }, { client: 'Khách hàng', none: 'Không có khách nào tên như vậy' })

/** Every client this person may see, by name. */
export function useClients(): { list: Client[]; name: (id: string) => string } {
  const box = useBox(), rows = useAll('row'), tables = useAll('table')
  const list = useMemo(() => buyersOf(box).map(({ id, name }) => ({ id, name })).sort((a, z) => a.name.localeCompare(z.name)), [box, rows, tables]), names = useMemo(() => new Map(list.map((one) => [one.id, one.name])), [list])
  return { list, name: (id) => names.get(id) ?? '–' }
}
export function ClientPick({ list, value, onPick, label, always }: { list: Client[]; value: string; onPick: (id: string) => void; label?: string; /** Somebody is always shown: there is nothing to clear. */ always?: boolean }) {
  const t = useT()
  return <SearchSelect className={always ? 'ws-always' : undefined} label={label ?? t.client} options={list.map((one) => ({ value: one.id, label: one.name }))} value={value || null} emptyMessage={t.none} onValueChange={(next) => onPick(next ?? '')} />
}
