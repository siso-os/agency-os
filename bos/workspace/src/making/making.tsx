// origin: siso build. Making: what is being made and what waits for it, and next to it what every such product costs and leaves.
import { useState } from 'react'
import { Plus } from 'lucide-react'
import { Button, SegmentedControl, StatusBadge, formatNumber } from '@siso-blocks/bos/ui'
import { DataTable, Sheet, type DeskColumn } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, useOne } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { nameOf, rowName } from '../base/links.ts'
import { PageTabs, Top, Two } from '../base/list.tsx'
import { fill } from '../base/money-say.ts'
import { NotHere, Nothing } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { Head } from '../base/parts.tsx'
import { exact } from '../base/type-over.tsx'
import { go, promised, to } from '../base/words.ts'
import { pictureOf } from '../buying/find.ts'
import { dayKey } from '../fields/values.ts'
import { limitsOf } from '../roles/rights.ts'
import { tableLot } from '../roles/things.ts'
import { listed } from './bits.tsx'
import { Compose } from './compose.tsx'
import { maySeeCost } from './hand.ts'
import type { Make, MakeState } from './kinds.ts'
import { Products } from './products.tsx'
import { Run } from './run.tsx'
import { shortagesFor } from './runs.ts'
import { useMakeT } from './words.ts'
import '../base/frame.css'
import './making.css'

const TONE: Record<MakeState, 'warn' | 'info' | 'ok' | 'quiet'> = { wait: 'warn', on: 'info', done: 'ok', off: 'quiet' }

export default function Making({ path: [at, more] }: { path: string[] }) {
  const box = useBox(), t = useMakeT(), runs = [...useAll('make')].sort((a, z) => z.at - a.at), rows = useAll('row'), tables = useAll('table')
  useAll('batch'); useAll('trip'); useAll('order'); useAll('role')
  const costs = maySeeCost(box), me = box.one('person', box.me), limits = limitsOf(box, me)
  const may = !!me && me.access !== 'guest' && (!limits.length || tables.some((table) => (!!table.stock || !!table.sell) && limits.every(({ roles }) => roles.some((role) => tableLot(role, table.id).change))))
  // "earns" is where this list stood at first; the address still opens it.
  const list = at === 'products' || at === 'recipes' || at === 'earns', planning = at === 'new', id = at && !list && !planning ? at : undefined, run = useOne('make', id), [shown, setShown] = useState(id)
  if (id && id !== shown) setShown(id)
  const last = useOne('make', shown), [asked, setAsked] = useState(false), done = () => { setAsked(false); if (planning) go('making') }
  if (id && !run) return <NotHere title={t.gone} back={['making']} backLabel={t.toMaking} />
  const made = rows.filter((one) => !one.bin && !!one.make?.parts.length), ahead = made.filter((one) => one.make!.as === 'made')
  const says = last ? [last.number, last.due && last.state !== 'done' && last.state !== 'off' ? `${t.by} ${promised(last.due)}` : '', last.who ? nameOf(box)('person', last.who) : ''].filter(Boolean).join(' · ') : ''
  return (
    <div className="ws-sheet ws-work">
      <Head title={t.title}>{may ? <Do icon={<Plus aria-hidden="true" />} label={t.makeSome} onClick={() => setAsked(true)} /> : null}</Head>
      <PageTabs label={t.title} at={list ? 'products' : 'runs'} all={[{ id: 'runs', label: t.tabRuns, href: to('making') }, { id: 'products', label: t.tabGoods, href: to('making', 'products') }]} />
      {list ? <Products rows={made} costs={costs} /> : <Runs runs={runs} may={may} onPlan={() => setAsked(true)} />}
      <Opened wide open={!!id} onClose={() => go('making')} title={last ? `${exact(last.n)} × ${rowName(box, last.row)}` : ''} description={says} aside={last ? <StatusBadge tone={TONE[last.state]}>{t[last.state]}</StatusBadge> : undefined}>
        {last ? <Run key={last.id} run={last} may={may} costs={costs} /> : null}
      </Opened>
      <Sheet open={asked || planning} onClose={done} title={t.makeSome}>{asked || planning ? <Compose first={planning ? more : undefined} products={ahead} onDone={(made) => { setAsked(false); go('making', made) }} /> : null}</Sheet>
    </div>
  )
}

function Runs({ runs, may, onPlan }: { runs: Make[]; may: boolean; onPlan: () => void }) {
  const box = useBox(), house = useHouse(), t = useMakeT(), called = nameOf(box), [show, setShow] = useState<'all' | MakeState>('all'), today = dayKey(Date.now())
  if (!runs.length) return <Nothing scene="reading-room" title={t.emptyTitle} line={t.emptyLine} under>{may ? <Button size="sm" variant="outline" onClick={onPlan}>{t.makeSome}</Button> : undefined}</Nothing>
  const heap = (state: MakeState) => runs.filter((one) => one.state === state).length, open = heap('wait') + heap('on')
  const lacks = new Map(runs.flatMap((one) => { if (one.state !== 'wait' && one.state !== 'on') return []; const short = shortagesFor(box, one.row, one.n, one.store); return short.length ? [[one.id, short.map((each) => each.name)] as const] : [] }))
  const columns: DeskColumn<Make>[] = [
    { id: 'thing', header: t.thing, value: (one) => rowName(box, one.row), cell: (one) => <Two picture={pictureOf(box, one.row)} top={rowName(box, one.row)} under={lacks.has(one.id) ? <span className="mk-lack">{fill(t.short, { list: listed(lacks.get(one.id)!, t.and) })}</span> : one.number} /> },
    { id: 'n', header: t.many, numeric: true, phone: 'named', value: (one) => one.n, cell: (one) => (one.done === undefined || one.done === one.n ? exact(one.n) : fill(t.of, { done: exact(one.done), n: exact(one.n) })) },
    { id: 'due', header: t.when, phone: 'line', value: (one) => one.due ?? '', cell: (one) => (one.due ? <span className={one.due < today && (one.state === 'wait' || one.state === 'on') ? 'mk-late' : undefined}>{promised(one.due)}</span> : '') },
    { id: 'who', header: t.who, phone: 'line', value: (one) => (one.who ? called('person', one.who) : ''), cell: (one) => (one.who ? called('person', one.who) : '') },
    { id: 'state', header: t.state, phone: 'end', value: (one) => t[one.state], cell: (one) => <StatusBadge tone={TONE[one.state]}>{t[one.state]}</StatusBadge> },
  ]
  return (
    <section className="mk-view" lang={house.lang}>
      <Top figure={formatNumber(open)} says={open === 1 ? t.oneOpenRun : t.openRuns} line={lacks.size ? fill(t.lacking, { n: formatNumber(lacks.size) }) : undefined}
        parts={(['wait', 'on', 'done'] as const).map((state) => ({ id: state, tone: TONE[state] as 'warn' | 'info' | 'ok', sum: heap(state), shown: formatNumber(heap(state)), says: t[state] }))} />
      <div className="dk-tools ws-work-line" role="group" aria-label={t.state}><span className="ws-work-slide"><SegmentedControl label={t.state} value={show} onValueChange={(next) => setShow(next as typeof show)} options={(['all', 'wait', 'on', 'done', 'off'] as const).filter((one) => one === 'all' || one === show || heap(one) > 0).map((value) => ({ value, label: `${t[value]} ${formatNumber(value === 'all' ? runs.length : heap(value))}` }))} /></span></div>
      <DataTable<Make> label={t.runs} rows={show === 'all' ? runs : runs.filter((one) => one.state === show)} columns={columns} openIn="thing" rowKey={(one) => one.id} columnFilters={false} memoryKey={false} maxHeight="none" pageSize={50} state="ready" onOpen={(one) => go('making', one.id)} empty={{ title: t.noMatch }} />
    </section>
  )
}
