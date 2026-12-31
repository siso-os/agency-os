// origin: siso build. An automation is set up or changed: which client's room, what sets it off, what it says. The client comes with the room and cannot be picked apart from it.
import { useState } from 'react'
import { ActionFoot } from '@siso-blocks/bos/desk'
import { Button, Field, Input, SearchSelect, Textarea } from '@siso-blocks/bos/ui'
import { useAll, useBox } from '../base/box.ts'
import { useClients } from '../base/clients.tsx'
import { typedCount } from '../base/money-say.ts'
import { setRule } from './acts.ts'
import type { RoomRule, RoomWhen } from './kinds.ts'
import { DEFAULT_MAX_WRITES_PER_HOUR } from './model.ts'
import { useTell } from './use-tell.ts'
import { useT } from './words.ts'

const WHENS: RoomWhen[] = ['file.new', 'post.out', 'by.hand']
export function RuleForm({ one, onDone }: { one?: RoomRule; onDone: () => void }) {
  const t = useT(), box = useBox(), tell = useTell(), { name } = useClients(), rooms = useAll('clientroom'), [said, setSaid] = useState({ room: one?.room ?? '', name: one?.name ?? '', when: one?.when ?? ('file.new' as RoomWhen), words: one?.words ?? t.first, most: String(one?.most ?? DEFAULT_MAX_WRITES_PER_HOUR) })
  const room = rooms.find((each) => each.id === said.room), most = typedCount(said.most), ready = !!room && !!said.name.trim() && !!said.words.trim() && most > 0
  return (
    <form className="ra-form" onSubmit={(event) => { event.preventDefault(); if (room && ready && tell(setRule(box, { ...said, client: room.client, most }, one), t.saved)) onDone() }}>
      {one ? null : <>
        <SearchSelect label={t.room} options={rooms.map((each) => ({ value: each.id, label: each.name, hint: name(each.client), disabled: each.status !== 'active' }))} value={said.room || null} onValueChange={(next) => setSaid({ ...said, room: next ?? '' })} />
        <SearchSelect label={t.when} options={WHENS.map((when) => ({ value: when, label: t[when] }))} value={said.when} onValueChange={(next) => { if (next) setSaid({ ...said, when: next as RoomWhen }) }} />
      </>}
      <Field label={t.name}>{(part) => <Input {...part} value={said.name} maxLength={120} onChange={(event) => setSaid({ ...said, name: event.target.value })} />}</Field>
      <Field label={t.words} {...(said.when === 'by.hand' ? {} : { help: t.wordsHelp })}>{(part) => <Textarea {...part} rows={4} value={said.words} maxLength={2000} onChange={(event) => setSaid({ ...said, words: event.target.value })} />}</Field>
      <Field label={t.most}>{(part) => <Input {...part} inputMode="numeric" value={said.most} maxLength={4} onChange={(event) => setSaid({ ...said, most: event.target.value })} />}</Field>
      <ActionFoot stick note={ready ? undefined : t.needs}><Button type="submit" disabled={!ready}>{one ? t.save : t.make}</Button></ActionFoot>
    </form>
  )
}
