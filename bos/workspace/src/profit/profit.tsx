// origin: siso build, after a partner's screens. The profit: what sold and what it earned, for everybody who may see orders; the rest for whoever keeps the books.
import { Suspense, useState } from 'react'
import { ArrowLeftRight, Download, ListTree, Lock, Pencil, Plus, Scale, SquareCheck, Layers } from 'lucide-react'
import { Drawer, MoreMenu } from '@siso-blocks/bos/desk'
import { Do } from '../base/do.tsx'
import { late } from '../base/late.ts'
import { Head } from '../base/parts.tsx'
import { Books } from '../books/pages.tsx'
import { Plans } from '../books/plans.tsx'
import { useB } from '../books/say.ts'
import { FlowPage, Have } from '../books/sheets.tsx'
import { go } from '../base/words.ts'
import { Write } from '../cash/write.tsx'
import { Weeks } from './ahead.tsx'
import { CashPlanView } from './cash-plan.tsx'
import { Budgets } from './budget.tsx'
import { Close } from './closing.tsx'
import { Moves } from './moves.tsx'
import { Tabs } from './parts.tsx'
import { WhatChanged } from './changed.tsx'
import { PlPlanView } from './pl-plan.tsx'
import { Bridge, Statement } from './pl.tsx'
import { SaleChecksView } from './sale-checks.tsx'
import { Sales } from './sales.tsx'
import { useT } from './say.ts'
import { useMore } from './say-more.ts'
import { Spend } from './spend.tsx'
import { useAheadClosed, useBooks, useCosts } from './use.ts'
import { useOnlyOwn } from './use-span.ts'
import '../buying/buying.css'
import '../cash/cash.css'
import '../goods/goods.css'
import '../today/today.css'
import './profit.css'

const Seller = late(() => import('./sellers.tsx').then((all) => ({ default: all.Seller })))
const RARE = ['bridge', 'checks', 'closing', 'moves'] as const
export default function Profit({ path }: { path: string[] }) {
  const own = useOnlyOwn()
  return own ? <Suspense fallback={null}><Seller person={own} report /></Suspense> : <Report path={path} />
}
function Report({ path: [said, ...more] }: { path: string[] }) {
  // Without the costs there is no profit to show, only what was sold.
  const t = useT(), m = useMore(), b = useB(), sees = useCosts(), books = useBooks() && sees, aheadClosed = !!useAheadClosed(), [form, setForm] = useState(false), all = [...(books ? [{ id: 'profit', label: t.title }] : []), { id: 'sales', label: t.sales }, ...(books ? [{ id: 'costs', label: t.costs }, { id: 'budget', label: t.budget }, { id: 'ahead', label: t.ahead }, { id: 'books', label: b.books }] : [])]
  const at = all.some((one) => one.id === said) || (books && RARE.some((one) => one === said)) ? said! : all[0]!.id, rare = RARE.find((one) => one === at)
  return <div className="ws-sheet ws-profit">
    <Head title={rare ? t[rare] : books ? t.title : t.report}>{books ? <><MoreMenu label={t.more} items={[{ id: 'checks', label: t.checks, icon: <SquareCheck aria-hidden="true" />, onSelect: () => go('profit', 'checks') }, { id: 'closing', label: t.closing, icon: <Lock aria-hidden="true" />, onSelect: () => go('profit', 'closing') }, { id: 'moves', label: t.moves, icon: <ArrowLeftRight aria-hidden="true" />, onSelect: () => go('profit', 'moves') }, { id: 'sort', label: m.sort, icon: <Layers aria-hidden="true" />, onSelect: () => go('profit', 'costs', 'sort') }, { id: 'list', label: b.list, icon: <ListTree aria-hidden="true" />, onSelect: () => go('profit', 'books', 'list') }, { id: 'bridge', label: t.bridge, icon: <Scale aria-hidden="true" />, onSelect: () => go('profit', 'bridge') }]} />{at === 'moves' ? <Do icon={<ArrowLeftRight aria-hidden="true" />} label={m.moveIt} onClick={() => setForm(true)} /> : at === 'costs' && more[0] !== 'sort' ? <Do icon={<Pencil aria-hidden="true" />} label={m.write} onClick={() => setForm(true)} /> : at === 'books' && more[0] === 'things' ? <Do icon={<Plus aria-hidden="true" />} label={b.addThing} onClick={() => setForm(true)} /> : at === 'books' && more[0] === 'prepaid' ? <Do icon={<Plus aria-hidden="true" />} label={b.addPrepaid} onClick={() => setForm(true)} /> : at === 'books' && more[0] === 'out' ? <Do icon={<Download aria-hidden="true" />} label={b.sendOut} onClick={() => setForm(true)} /> : null}</> : null}</Head>
    <Tabs label={books ? t.title : t.report} at={at} all={all} />
    {at === 'profit' ? more[0] === 'changed' ? <WhatChanged /> : more[0] === 'have' ? <Have /> : more[0] === 'flow' ? <FlowPage /> : <Statement path={more} /> : at === 'books' ? <Books path={more} form={form} setForm={setForm} /> : at === 'costs' ? <Spend path={more} /> : at === 'budget' ? more[0] === 'sales' ? <Plans month={more[1]} /> : more[0] === 'plan' ? <PlPlanView /> : <Budgets path={more} /> : at === 'ahead' ? more[0] === 'plan' || (!more.length && aheadClosed) ? <CashPlanView /> : <Weeks path={more} /> : at === 'checks' ? <SaleChecksView /> : at === 'closing' ? <Close /> : at === 'moves' ? <Moves form={form} setForm={setForm} /> : at === 'bridge' ? <Bridge /> : <Sales path={more} />}
    {at === 'costs' ? <Drawer open={form} onClose={() => setForm(false)} title={m.write} closeLabel={m.close}><Write key={form ? 'open' : 'shut'} onClose={() => setForm(false)} /></Drawer> : null}
  </div>
}
