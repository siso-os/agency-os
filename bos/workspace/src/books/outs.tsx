// origin: a partner's screen, set on the box and drawn in our hand. Files for the accountant: made of some days, kept just as they went, and marked when one of those
// days is not what it was.
import { useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, Drawer } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import type { Handed } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { closedUntil } from '../profit/closed.ts'
import { Pick } from '../profit/parts.tsx'
import { dayOn } from '../profit/period.ts'
import { daySays, fill, periodSays } from '../profit/say.ts'
import { usePeriod } from '../profit/use.ts'
import { dayKey } from '../fields/values.ts'
import { changed, handOut, opened, WAYS, type Way } from './out.ts'
import { whatOf } from './papers.ts'
import { useB, whatSays } from './say.ts'
import { useEntries } from './use.ts'
import { BookViews } from './views.tsx'

export function Outs({ form, setForm }: { form: boolean; setForm: (open: boolean) => void }) {
  const b = useB(), box = useBox(), all = useEntries(), people = usePeople(), { toast } = useToast(), files = useAll('handed'), list = useMemo(() => [...files].sort((a, z) => z.at - a.at).map((one) => ({ one, other: changed(all, one) })), [files, all])
  const again = async (one: Handed) => { const bytes = await opened(one); if (!bytes) { toast({ type: 'error', title: b.broken }); return } (await import('../print/here.ts')).saveAs(bytes, one.name, 'application/octet-stream') }
  return <>
    <div className="ws-profit-when"><BookViews at="out" /></div>
    {list.length ? <section className="ws-books-list" data-out="" aria-label={b.out}><ul>{list.map(({ one, other }) => <li key={one.id}><button type="button" title={b.again} onClick={() => void again(one)}><span className="ws-books-name"><b>{one.name}{other ? <mark>{b.nowOther}</mark> : null}</b><small>{[`${daySays(one.from)} – ${daySays(one.until, true)}`, fill(b.entriesN, { n: one.many }), people.get(one.by)?.name, daySays(dayKey(one.at))].filter(Boolean).join(' · ')}</small>{other ? <small>{b.nowOtherWhy}</small> : null}</span><span title={`SHA-256 ${one.sum}`}><small>{one.sum.slice(0, 8)}</small></span><Download aria-hidden="true" /></button></li>)}</ul><p className="ws-profit-note">{b.asMade}</p></section>
      : <Nothing under scene="reading-room" title={b.noOut} line={b.noOutWhy}><Button onClick={() => setForm(true)}><Download aria-hidden="true" />{b.sendOut}</Button></Nothing>}
    <Drawer open={form} onClose={() => setForm(false)} title={b.sendOut} closeLabel={b.close}><Make key={form ? 1 : 0} onClose={() => setForm(false)} /></Drawer>
  </>
}
function Make({ onClose }: { onClose: () => void }) {
  const b = useB(), box = useBox(), { ledger } = useHouse(), all = useEntries(), when = usePeriod(), { toast } = useToast(), { one, today } = when, ways = (Object.keys(WAYS) as Way[]).filter((id) => !('list' in WAYS[id]) || WAYS[id].list === ledger?.list), [way, setWay] = useState<Way>(ways.at(-1)!), [busy, setBusy] = useState(false)
  const until = today <= one.until ? dayOn(today, -1) : one.until, shut = closedUntil(box), openStill = !shut || shut < one.until
  const make = async () => {
    setBusy(true)
    const file = await handOut(box, all, { from: one.from, until }, way, { head: [b.h_day, b.h_no, b.h_paper, b.h_own, b.h_account, b.h_name, b.debit, b.credit], what: (paper) => whatSays(b, whatOf(paper)), file: `${b.file} ${periodSays(one)}`.replace(/\//g, '-') }), bytes = file && (await opened(file)); setBusy(false)
    if (!file || !bytes) { toast({ type: 'error', title: b.nothingOut }); return }
    ;(await import('../print/here.ts')).saveAs(bytes, file.name, 'application/octet-stream'); toast({ type: 'success', title: b.madeFile }); onClose()
  }
  return <form className="ws-profit-form" onSubmit={(event) => { event.preventDefault(); if (!busy) void make() }}>
    <Pick when={when} />
    <fieldset className="ws-books-pick"><legend className="sr-only">{b.sendOut}</legend>{ways.map((id) => <label key={id}><input type="radio" name="way" checked={way === id} onChange={() => setWay(id)} /><span><b>{b[`o_${id}`]}</b><small>{b[`o_${id}Why`]}</small></span></label>)}</fieldset>
    <p className="ws-profit-note">{today <= one.until ? b.untilY : openStill ? b.openMonth : ''}</p>
    <ActionFoot stick><Button type="submit" disabled={busy}><Download aria-hidden="true" />{b.sendOut}</Button></ActionFoot>
  </form>
}
