// origin: siso build. Who keeps a page and when it is looked at again, in the line under its name; and what there is to look at, above the writing.
import { useMemo } from 'react'
import { ArrowRight, CalendarClock, Check, CircleAlert } from 'lucide-react'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, usePeople } from '../base/box.ts'
import { agreed, factHref, factName, untrue } from '../base/facts.ts'
import type { Doc } from '../base/model.ts'
import { PickList, Pop } from '../base/pop.tsx'
import { words } from '../base/words.ts'
import { dayAt } from '../fields/values.ts'
import { when } from '../base/words.ts'
import { EVERY, isDue, keeperOf, lookEvery, stillRight } from './keeper.ts'

const useT = words(
  { nobody: 'Choose who keeps it', keeps: 'keeps it', who: 'Who keeps this page', again: 'Look at it again', never: 'Never', m1: 'Month', m3: '3 months', m6: '6 months', m12: 'Year', next: 'Look again', due: 'Time to look at this page again', right: 'Still right', changed: 'This has changed since it was written', seen: 'It is right now', gone: 'gone' },
  { nobody: 'Chọn người phụ trách', keeps: 'phụ trách', who: 'Ai phụ trách trang này', again: 'Xem lại', never: 'Không', m1: 'Tháng', m3: '3 tháng', m6: '6 tháng', m12: 'Năm', next: 'Xem lại', due: 'Đến lúc xem lại trang này', right: 'Vẫn đúng', changed: 'Đã thay đổi kể từ khi viết', seen: 'Giờ đã đúng', gone: 'đã xoá' },
)
export function Keep({ doc, may }: { doc: Doc; may: boolean }) {
  const box = useBox(), t = useT(), all = usePeople(), keeper = all.get(keeperOf(doc)), every = doc.look?.every ?? 0, names: Record<number, string> = { 0: t.never, 1: t.m1, 3: t.m3, 6: t.m6, 12: t.m12 }
  const inside = <>{doc.keeper || doc.look ? <><Who person={keeper} size={20} /><span>{keeper?.name} {t.keeps}</span></> : <span>{t.nobody}</span>}{doc.look ? <span data-look={isDue(doc) ? 'due' : ''}><CalendarClock aria-hidden="true" />{t.next} {when(dayAt(doc.look.next))}</span> : null}</>
  if (!may) return doc.keeper || doc.look ? <span>{inside}</span> : null
  return (
    <Pop label={t.who} className="ws-keep-pop" trigger={<button type="button" className="ws-keep">{inside}</button>}>
      {(close) => <>
        <h3>{t.again}</h3><div className="ws-keep-every" role="radiogroup" aria-label={t.again}>{[0, ...EVERY].map((one) => <button key={one} type="button" role="radio" aria-checked={every === one} onClick={() => lookEvery(box, doc, one)}>{names[one]}</button>)}</div>
        <h3>{t.who}</h3><PickList label={t.who} chosen={[keeperOf(doc)]} items={[...all.values()].filter((one) => !one.left && one.access !== 'guest').map((one) => ({ id: one.id, label: one.name, line: one.role, mark: <Who person={one} size={26} /> }))} onPick={(keeper) => { box.patch('doc', doc.id, { keeper }); close() }} />
      </>}
    </Pop>
  )
}
/** What is no longer true, as it was and as it is; or only that the day has come. */
export function Due({ doc, may, onGo }: { doc: Doc; may: boolean; onGo: (block: string) => void }) {
  const box = useBox(), t = useT(), rows = useAll('row'), people = useAll('person'), rules = useAll('rule'), wrong = useMemo(() => untrue(box, doc.body), [box, doc.body, rows, people, rules]), due = isDue(doc)
  if (doc.bin || (!wrong.length && !due)) return null
  return (
    <section className="ws-true">
      <h2>{wrong.length ? <CircleAlert aria-hidden="true" /> : <CalendarClock aria-hidden="true" />}{wrong.length ? t.changed : t.due}</h2>
      {wrong.length ? <ul>{wrong.map(({ block, fact, now }, n) => { const [whose, what] = factName(box, fact); return <li key={n}><button type="button" onClick={() => onGo(block)}><span>{whose} <small>{what}</small></span><s>{fact.was}</s><ArrowRight aria-hidden="true" /><b>{now ?? t.gone}</b></button><a href={factHref(box, fact)} aria-label={`${whose} ${what}`}><ArrowRight aria-hidden="true" /></a></li> })}</ul> : null}
      {may ? <button type="button" className="ws-true-do" onClick={() => box.together(() => { if (wrong.length) agreed(box, doc); if (doc.look) stillRight(box, box.one('doc', doc.id)!) })}><Check aria-hidden="true" />{wrong.length ? t.seen : t.right}</button> : null}
    </section>
  )
}
