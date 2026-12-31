// origin: siso build. What came from outside for one customer, supplier or case: the way in that is open, what waits for a look, and what was taken in.
import { useState } from 'react'
import { Check, Copy, FileText, Link2, TriangleAlert, X } from 'lucide-react'
import { Button, dateFormat, getLocale, intlLocale, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { newId, type Hatch, type HatchFile, type Kept } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { when } from '../base/words.ts'
import { dayAfter, dayIn, wallOf } from '../calendar/times.ts'
import { sizeWords, useKept } from '../files/use-kept.ts'
import { addressFor, useCopied } from '../doors/use-window.ts'
import { fill } from '../till/said.ts'
import { answered, DAYS, hatchesOn, isOpen, MOST_IN, newHatch, waiting } from './hatch.ts'
import { useT } from './say.ts'
import './hatch.css'

/** Does a file wait here for somebody to look? Then it stands before what is only to be read. */
export const useWaits = (on: Hatch['on']) => useAll('hatch').some((one) => one.on.of === on.of && one.on.id === on.id && waiting(one).length > 0)
const dayWords = (day: string) => dateFormat(intlLocale(getLocale()), { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(wallOf(day))
/** `name`: what it belongs to, as people call it, and whom a new link is for unless somebody says otherwise. */
export function Hatches({ on, name, who }: { on: Hatch['on']; name: string; who?: string }) {
  const box = useBox(), t = useT(), today = dayIn(Date.now(), useHouse().zone), all = useAll('hatch'), files = useAll('file'), guest = box.one('person', box.me)?.access === 'guest'
  const mine = all.length ? hatchesOn(box, on) : [], open = mine.filter((one) => isOpen(one, today)), waits = mine.flatMap((one) => waiting(one).map((file) => ({ one, file }))).sort((a, z) => a.file.at - z.file.at), kept = files.filter((one) => one.of === `${on.of}/${on.id}` && !one.bin).sort((a, z) => z.at - a.at)
  if (guest && !kept.length) return null
  return (
    <section className="ws-hatch">
      <header><h2>{t.files}</h2>{guest ? null : <Pop label={t.ask} align="end" trigger={<Button variant="ghost" size="sm">{t.ask}</Button>}>{(close) => <Ask on={on} who={who ?? name} today={today} onDone={close} />}</Pop>}</header>
      {waits.length ? <p>{fill(t.look, { who: waits[0]!.one.who })}</p> : null}
      {waits.length ? <ul>{waits.map(({ one, file }) => <Waits key={file.id} one={one} file={file} name={name} />)}</ul> : null}
      {open.length ? <ul>{open.map((one) => <Open key={one.id} one={one} />)}</ul> : null}
      {kept.length ? <ul>{kept.slice(0, 12).map((file) => <In key={file.id} file={file} />)}</ul> : null}
    </section>
  )
}
function Ask({ on, who: first, today, onDone }: { on: Hatch['on']; who: string; today: string; onDone: () => void }) {
  const box = useBox(), t = useT(), { toast } = useToast(), [who, setWho] = useState(first), [what, setWhat] = useState(''), [days, setDays] = useState<number>(7)
  const make = () => { const one = box.put('hatch', newHatch(newId(), on, who, dayAfter(today, days), what, box.me, Date.now())); void navigator.clipboard.writeText(addressFor(box, one.key)).catch(() => {}); toast({ type: 'success', title: fill(t.made, { who: one.who }) }); onDone() }
  return (
    <form className="ws-hatch-ask" onSubmit={(event) => { event.preventDefault(); if (who.trim()) make() }}>
      <p>{t.askLine}</p>
      <label><span>{t.who}</span><input className="ws-box" value={who} maxLength={80} required onChange={(event) => setWho(event.target.value)} /></label>
      <label><span>{t.what}</span><textarea className="ws-box" rows={2} maxLength={400} placeholder={t.whatHint} value={what} onChange={(event) => setWhat(event.target.value)} /></label>
      <fieldset><legend>{t.days}</legend>{DAYS.map((n) => <label key={n}><input type="radio" name="days" checked={days === n} onChange={() => setDays(n)} /><span>{fill(t.day, { n: String(n) })}</span></label>)}</fieldset>
      <Button type="submit" disabled={!who.trim()}><Link2 aria-hidden="true" />{t.make}</Button>
    </form>
  )
}
function Open({ one }: { one: Hatch }) {
  const box = useBox(), t = useT(), { toast } = useToast(), [did, copy] = useCopied(addressFor(box, one.key)), n = one.came?.length ?? 0
  return (
    <li>
      <i aria-hidden="true"><Link2 /></i>
      <span><b>{fill(t.open, { who: one.who, d: dayWords(one.until) })}</b><small>{n >= MOST_IN ? t.full : n ? (n === 1 ? t.oneIn : fill(t.manyIn, { n: String(n) })) : t.none}{one.words ? ` · ${one.words}` : ''}</small></span>
      <div><Button variant="ghost" size="sm" onClick={copy}>{did ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}{did ? t.copied : t.copy}</Button><Button variant="ghost" size="sm" onClick={() => { box.patch('hatch', one.id, { off: Date.now() }); toast({ type: 'success', title: t.took }) }}><X aria-hidden="true" />{t.back}</Button></div>
    </li>
  )
}
function Waits({ one, file, name }: { one: Hatch; file: HatchFile; name: string }) {
  const box = useBox(), t = useT(), { toast } = useToast()
  const say = (yes: boolean) => { const now = box.one('hatch', one.id); if (!now) return; const { came, kept } = answered(now, file.id, yes, box.me, Date.now()); box.together(() => { box.patch('hatch', one.id, { came }); if (kept) box.put('file', kept) }); toast({ type: 'success', title: yes ? fill(t.isIn, { name: file.name, of: name }) : t.out }) }
  return (
    <li data-waits>
      <i aria-hidden="true">{file.odd ? <TriangleAlert /> : <FileText />}</i>
      <span><b>{file.name}</b><small>{fill(t.from, { who: one.who, d: when(file.at) })} · {sizeWords(file.size)}</small>{file.odd ? <em>{t.odd}</em> : null}</span>
      <div><Button variant="outline" size="sm" onClick={() => say(true)}><Check aria-hidden="true" />{t.yes}</Button><Button variant="ghost" size="sm" onClick={() => say(false)}><X aria-hidden="true" />{t.no}</Button></div>
    </li>
  )
}
function In({ file }: { file: Kept }) {
  const url = useKept(file)
  return <li><i aria-hidden="true"><FileText /></i><a href={url ?? undefined} download={file.name} aria-disabled={!url || undefined}><b>{file.name}</b><small>{when(file.at)} · {sizeWords(file.size)}</small></a></li>
}
