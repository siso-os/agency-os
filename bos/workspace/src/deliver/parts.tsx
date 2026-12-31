// origin: a partner's screens, drawn in our own hand. What more than one page about parcels shows: how far one is, the goods that came back, and why a line of a
// file is what it is.
import { Undo2 } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { TONE } from '../base/glyph.tsx'
import { Two } from '../base/list.tsx'
import type { Parcel } from '../base/model.ts'
import { go } from '../base/words.ts'
import { Things, usePictures } from '../orders/things.tsx'
import { stepOf } from './parcel.ts'
import { fill, stateSays, useT } from './say.ts'
import { day } from './say.ts'
import '../base/state.css'

export function State({ one }: { one: Pick<Parcel, 'state' | 'got'> }) { const { lang } = useHouse(), { label, tone } = stateSays(lang, one); return <span className="ws-dlv-state" style={TONE[tone]}>{label}</span> }
/** One job for each parcel that came back. Whoever is in the store takes it in. */
export function Waits({ list }: { list: Parcel[] }) {
  const box = useBox(), t = useT(), pictures = usePictures()
  return (
    <section className="ws-dlv-back" aria-label={t.toStore}>
      <h2>{t.toStore}</h2>
      <ul>{list.map((one) => { const order = box.one('order', one.order), lines = order?.lines.flatMap((line) => { const part = one.part?.find((each) => each.line === line.id); return one.part && !part ? [] : [part ? { ...line, count: part.count } : line] }) ?? [], since = stepOf(one, 'back')?.on, first = lines[0], says = first ? `${first.count > 1 ? `${first.count} × ` : ''}${first.words}` : '', what = lines.length > 1 ? fill(t.others, { w: says, n: lines.length - 1 }) : says
        return <li key={one.id}><Two mark={<Undo2 />} top={one.to.name || one.number} under={[one.to.name ? one.number : '', since ? fill(t.since, { d: day(since) }) : '', what].filter(Boolean).join(' · ')} /><Things lines={lines} pictures={pictures} /><Button variant="outline" size="sm" onClick={() => go('deliver', 'at', one.id)}>{t.take}</Button></li> })}</ul>
    </section>
  )
}
