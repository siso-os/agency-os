// origin: a partner's screen, taken over as code and drawn in our own hand.
// The codes a scanner reads: what has none gets one of ours at a press, all of them at once or one by one, and the labels are a press further. Under
// it what a scanner cannot tell apart, and what was typed wrong.
import type { ReactNode } from 'react'
import { ScanLine } from 'lucide-react'
import { Button, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { useBox } from '../base/box.ts'
import { Top, type Part } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { go } from '../base/words.ts'
import { many } from '../store/bits.tsx'
import { fill } from '../store/words.ts'
import { Bar } from '../base/page-bar.tsx'
import { codesIn, giveCodes } from './codes.ts'
import { useCodesT } from './codes-words.ts'
import type { Thing } from './list.ts'
import { Picture } from '../base/picture.tsx'
import { toLabels, useMayChange, useMore, useThings } from './use.ts'
import { useT } from './words.ts'
import './codes.css'

export default function Codes() {
  const box = useBox(), t = useT(), c = useCodesT(), { toast } = useToast(), all = useThings(), may = useMayChange(), { none, shared, wrong, fine } = codesIn(all), more = useMore<HTMLParagraphElement>(none.length, 0), can = (one: Thing) => may(one.table, one.row, one.table.sell!.code!), some = none.filter(can)
  const give = (things: Thing[]) => {
    const got = giveCodes(box, things, (one, field) => may(one.table, one.row, field)); if (!got.size) return
    toast({ type: 'success', title: many(got.size, c.gave), action: { label: c.print, onClick: () => toLabels(things.filter((one) => got.has(one.id)), all) } })
  }
  const parts: Part[] = ([['none', 'warn', none.length], ['shared', 'crit', new Set(shared.flatMap((one) => one.things)).size], ['wrong', 'crit', wrong.length], ['fine', 'neutral', fine]] as const).map(([id, tone, sum]) => ({ id, tone, sum, shown: formatNumber(sum), says: c[id] }))
  if (!none.length && !shared.length && !wrong.length) return <div className="ws-sheet gd-page"><Bar title={c.title} say={t.more} back={{ at: ['goods'], label: t.title }} /><Nothing scene="all-done" title={c.good} /></div>
  return (
    <div className="ws-sheet gd-page">
      <Bar title={c.title} say={t.more} back={{ at: ['goods'], label: t.title }} act={some.length ? { label: fill(c.giveAll, { n: formatNumber(some.length) }), icon: <ScanLine aria-hidden="true" />, run: () => give(some) } : undefined} />
      <Top figure={formatNumber(none.length)} says={many(none.length, c.says)} parts={parts} />
      {none.length ? <Heap title={c.noneTitle} line={c.noneLine}>{none.slice(0, more.to).map((one) => <One key={one.id} one={one}>{can(one) ? <Button size="sm" variant="outline" aria-label={`${c.give}: ${one.name}`} onClick={() => give([one])}>{c.give}</Button> : null}</One>)}{none.length > more.to ? <li><p ref={more.end}>{fill(c.more, { n: formatNumber(none.length - more.to) })}</p></li> : null}</Heap> : null}
      {shared.length ? <Heap title={c.sharedTitle} line={c.sharedLine}>{shared.flatMap(({ code, things }) => things.map((one) => <One key={`${code} ${one.id}`} one={one} code={code}>{can(one) ? <Button size="sm" variant="outline" aria-label={`${c.other}: ${one.name}`} onClick={() => go('goods', one.id, 'code')}>{c.other}</Button> : null}</One>))}</Heap> : null}
      {wrong.length ? <Heap title={c.wrongTitle} line={c.wrongLine}>{wrong.map((one) => <One key={one.id} one={one} code={one.code}>{can(one) ? <Button size="sm" variant="outline" aria-label={`${c.put}: ${one.name}`} onClick={() => go('goods', one.id, 'code')}>{c.put}</Button> : null}</One>)}</Heap> : null}
    </div>
  )
}
const Heap = ({ title, line, children }: { title: string; line: string; children: ReactNode }) => <section className="gc-heap"><h2>{title}</h2><p>{line}</p><ul>{children}</ul></section>
const One = ({ one, code, children }: { one: Thing; code?: string; children: ReactNode }) => <li><Picture src={one.pictures[0]} /><button type="button" onClick={() => go('goods', one.id)}><b>{one.name}</b><small translate="no" className="notranslate">{code ?? ([one.brand, one.group].filter(Boolean).join(' · ') || '—')}</small></button>{children}</li>
