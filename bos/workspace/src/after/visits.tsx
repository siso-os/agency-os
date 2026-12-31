// origin: siso build. Who goes where: those of this week on top of everything, by day and hour; what is over stands behind its own name.
import { useState } from 'react'
import { Button, SearchInput, SegmentedControl, StateNotice } from '@siso-blocks/bos/ui'
import { best, DataTable, type DeskColumn } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import { Top, Two } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { Faces } from '../base/parts.tsx'
import { clock, go, when } from '../base/words.ts'
import { numbered } from '../till/said.ts'
import { goesThere, KINDS_OF, stillOn } from './errand.ts'
import { State } from './parts.tsx'
import { kindSays, useT, visitSays } from './say.ts'
import type { After } from './use.ts'

type One = After['visits'][number]
export function Visits({ all: { visits, soon, today } }: { all: After }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), [q, setQ] = useState(''), [show, setShow] = useState<'open' | 'all'>('open'), [kind, setKind] = useState('')
  const open = visits.filter(({ one }) => stillOn(one)), some = (show === 'open' && !q.trim() ? open : visits).filter(({ one }) => !kind || one.what === kind), rows = q.trim() ? best(q.trim(), some, ({ one }) => ({ label: one.who, codes: [one.number, one.phone], more: [one.about, one.place] })) : some
  if (!visits.length) return <Nothing under scene="out-for-delivery" title={t.noVisits} line={t.noVisitsLine}><Button variant="outline" onClick={() => go('after', 'go')}>{t.newVisit}</Button></Nothing>
  const columns: DeskColumn<One>[] = [
    { id: 'when', header: t.day, sortable: true, priority: 2, value: (row) => row.start, cell: (row) => <span className={row.day < today && stillOn(row.one) ? 'text-crit' : undefined}>{when(row.start)}, {clock(row.start)}</span> },
    { id: 'who', header: t.who, sortable: false, value: ({ one }) => one.who, cell: (row) => <Two who={row.one.who} top={row.one.who} under={<>{`${kindSays(lang, row.one.what)}: ${row.one.about}`}</>} /> },
    { id: 'place', header: t.place, sortable: false, priority: 3, value: ({ one }) => one.place, cell: ({ one }) => <span className="ws-aft-short text-muted-foreground">{one.place}</span> },
    { id: 'people', header: t.people, sortable: false, priority: 2, value: ({ one }) => goesThere(box, one).join(), cell: ({ one }) => <Faces ids={goesThere(box, one)} size={26} /> },
    { id: 'state', header: t.state, sortable: false, phone: 'end', value: ({ one }) => one.state, cell: (row) => <span className="ws-aft-stand"><State said={visitSays(lang, row.one.state)} /><small>{when(row.start)}, {clock(row.start)}</small></span> },
  ]
  return (
    <div className="ws-dlv-part">
      <Top figure={numbered(soon.length)} says={soon.length === 1 ? t.weekOne : t.week} parts={KINDS_OF.map((what) => { const n = soon.filter(({ one }) => one.what === what).length; return { id: what, sum: n, shown: numbered(n), says: kindSays(lang, what).toLowerCase(), tone: ({ fit: 'action', mend: 'warn', measure: 'info', care: 'ok' } as const)[what], go: () => { setShow('open'); setKind(kind === what ? '' : what) } } })} />
      <div className="dk-tools" role="group" aria-label={t.visits}>
        <SearchInput value={q} onValueChange={setQ} label={t.find} placeholder={t.find} />
        <div className="ws-dlv-views"><SegmentedControl label={t.state} value={show} onValueChange={(to) => { setShow(to as 'open'); setKind('') }} options={[{ value: 'open', label: `${t.open} ${numbered(open.length)}` }, { value: 'all', label: `${t.all} ${numbered(visits.length)}` }]} /></div>
      </div>
      {rows.length ? <DataTable<One> label={t.visits} columns={columns} rows={rows} rowKey={({ one }) => one.id} columnFilters={false} state="ready" onOpen={({ one }) => go('after', 'visit', one.id)} /> : <StateNotice kind="no-results" title={t.none} action={<Button variant="outline" onClick={() => { setQ(''); setShow('all'); setKind('') }}>{t.clear}</Button>} />}
    </div>
  )
}
