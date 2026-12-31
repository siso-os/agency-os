// origin: siso build. One place with several ways to see it, as links in one small row: the profit beside what you have and where the money went, the costs beside
// what you sell, and the parts of the books.
import { openTabs } from '../base/reading.ts'
import { to } from '../base/words.ts'
import { useB } from './say.ts'
import { useAheadClosed } from '../profit/use.ts'
import { useBooksClosed } from './use.ts'
import './books.css'

export const BOOKS = ['accounts', 'journal', 'tax', 'things', 'prepaid', 'out'] as const
export function Ways({ at, all, label }: { at: string; label: string; all: { id: string; name: string; path: string[] }[] }) { return <nav className="ws-books-ways" aria-label={label}>{all.map((one) => <a key={one.id} href={to(...one.path)} aria-current={one.id === at ? 'page' : undefined}>{one.name}</a>)}</nav> }
export function Views({ at }: { at: 'profit' | 'changed' | 'have' | 'flow' }) { const b = useB(), closed = !!useBooksClosed(); return <Ways label={b.view} at={at} all={openTabs([{ id: 'profit', name: b.loss, path: ['profit', 'profit'] }, { id: 'changed', name: b.changed, path: ['profit', 'profit', 'changed'] }, { id: 'have', name: b.have, path: ['profit', 'profit', 'have'] }, { id: 'flow', name: b.flow, path: ['profit', 'profit', 'flow'] }], at, { have: closed })} /> }
export function BudgetViews({ at }: { at: 'costs' | 'sales' | 'plan' }) { const b = useB(); return <Ways label={b.view} at={at} all={[{ id: 'costs', name: b.costs, path: ['profit', 'budget'] }, { id: 'sales', name: b.sales, path: ['profit', 'budget', 'sales'] }, { id: 'plan', name: b.plPlan, path: ['profit', 'budget', 'plan'] }]} /> }
/** Whoever may not know the weeks opens on the plan (`profit.tsx`), and then there is nothing to choose between. */
export function AheadViews({ at }: { at: 'weeks' | 'plan' }) { const b = useB(), closed = !!useAheadClosed(); return closed && at === 'plan' ? null : <Ways label={b.view} at={at} all={[{ id: 'weeks', name: b.aheadWeeks, path: ['profit', 'ahead'] }, { id: 'plan', name: b.cashPlan, path: ['profit', 'ahead', 'plan'] }]} /> }
export function SalesViews({ at }: { at: 'sales' | 'checks' }) { const b = useB(); return <Ways label={b.view} at={at} all={[{ id: 'sales', name: b.sales, path: ['profit', 'sales'] }, { id: 'checks', name: b.checks, path: ['profit', 'checks'] }]} /> }
export function BookViews({ at }: { at: string }) { const b = useB(), closed = !!useBooksClosed(); return <Ways label={b.books} at={at} all={openTabs(BOOKS.map((id) => ({ id, name: b[id], path: ['profit', 'books', ...(id === 'accounts' ? [] : [id])] })), at, { accounts: closed, journal: closed, out: closed })} /> }
