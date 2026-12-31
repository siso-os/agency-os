// origin: siso build. Every automation: whose room it speaks in, what sets it off, and how often it spoke.
import { DataTable, type DeskColumn } from '@siso-blocks/bos/desk'
import { formatNumber, StatusBadge } from '@siso-blocks/bos/ui'
import { useAll } from '../base/box.ts'
import { useClients } from '../base/clients.tsx'
import { Two } from '../base/list.tsx'
import { go } from '../base/words.ts'
import type { RoomRule } from './kinds.ts'
import { placeSays, useT } from './words.ts'

export function Rules({ rules }: { rules: RoomRule[] }) {
  const t = useT(), { name } = useClients(), rooms = new Map(useAll('clientroom').map((one) => [one.id, one.name])), times = new Map<string, number>(); for (const one of useAll('roomrun')) times.set(one.rule, (times.get(one.rule) ?? 0) + 1)
  const columns: DeskColumn<RoomRule>[] = [
    { id: 'rule', header: t.rule, sortable: false, value: (one) => one.name, cell: (one) => <Two top={one.name} under={placeSays(name(one.client), rooms.get(one.room))} /> },
    { id: 'when', header: t.when, sortable: false, priority: 2, value: (one) => t[one.when], cell: (one) => t[one.when] },
    { id: 'said', header: t.said, sortable: true, numeric: true, priority: 2, value: (one) => times.get(one.id) ?? 0, cell: (one) => formatNumber(times.get(one.id) ?? 0) },
    { id: 'state', header: t.state, sortable: false, phone: 'end', value: (one) => (one.on ? t.on : t.off), cell: (one) => <StatusBadge tone={one.on ? 'ok' : 'quiet'}>{one.on ? t.on : t.off}</StatusBadge> },
  ]
  return <DataTable<RoomRule> label={t.title} columns={columns} rows={rules} rowKey={(one) => one.id} openIn="rule" columnFilters={false} maxHeight="none" state="ready" onOpen={(one) => go('room-automations', one.id)} />
}
