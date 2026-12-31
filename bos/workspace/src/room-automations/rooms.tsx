// origin: siso build. Which room belongs to which client. A room is given once; it can be kept quiet, never handed to another client.
import { useState } from 'react'
import { ActionFoot, DataTable, RowMenu, type DeskColumn } from '@siso-blocks/bos/desk'
import { Button, SearchSelect, StatusBadge } from '@siso-blocks/bos/ui'
import { useAll, useBox } from '../base/box.ts'
import { ClientPick, useClients } from '../base/clients.tsx'
import { Two } from '../base/list.tsx'
import { to } from '../base/words.ts'
import { freeRooms, giveRoom, makeRoom, setRoom } from './acts.ts'
import type { RoomOf } from './kinds.ts'
import { useTell } from './use-tell.ts'
import { ROOM_TONE, useT } from './words.ts'

export function Rooms() {
  const t = useT(), box = useBox(), tell = useTell(), { name } = useClients(), all = useAll('clientroom')
  const columns: DeskColumn<RoomOf>[] = [
    { id: 'room', header: t.room, sortable: false, value: (one) => one.name, cell: (one) => <Two top={<a className="ra-link" href={to('talk', one.id)}>{one.name}</a>} {...(name(one.client) === one.name ? {} : { under: name(one.client) })} /> },
    { id: 'state', header: t.state, sortable: false, phone: 'end', value: (one) => t[one.status], cell: (one) => <StatusBadge tone={ROOM_TONE[one.status]}>{t[one.status]}</StatusBadge> },
    { id: 'more', header: '', sortable: false, phone: 'menu', cell: (one) => <RowMenu items={[one.status === 'active' ? { id: 'lock', label: t.lock, onSelect: () => tell(setRoom(box, one, 'locked')) } : { id: 'open', label: t.unlock, onSelect: () => tell(setRoom(box, one, 'active')) }]} /> },
  ]
  return <DataTable<RoomOf> label={t.tabRooms} columns={columns} rows={all} rowKey={(one) => one.id} columnFilters={false} maxHeight="none" state="ready" />
}
export function GiveRoom({ onDone }: { onDone: () => void }) {
  const t = useT(), box = useBox(), tell = useTell(), { list, name } = useClients(), [client, setClient] = useState(''), [id, setId] = useState(''); useAll('room'); useAll('clientroom')
  const free = freeRooms(box), room = free.find((one) => one.id === id)
  return (
    <form className="ra-form" onSubmit={(event) => { event.preventDefault(); if (client && room && tell(giveRoom(box, client, room), t.saved)) onDone() }}>
      <ClientPick list={list} value={client} onPick={setClient} />
      {free.length ? <SearchSelect label={t.pickRoom} description={t.onlyMine} options={free.map((one) => ({ value: one.id, label: one.name }))} value={id || null} onValueChange={(next) => setId(next ?? '')} /> : null}
      <ActionFoot stick><Button type="button" variant="outline" disabled={!client} onClick={() => { if (tell(makeRoom(box, client, name(client)), t.saved)) onDone() }}>{t.newRoom}</Button><Button type="submit" disabled={!client || !room}>{t.give}</Button></ActionFoot>
    </form>
  )
}
