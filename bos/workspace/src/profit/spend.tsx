// origin: a partner's screen, set on the box and drawn in our hand. What was spent, the large ones first and what is in each, down to the row that was paid;
// and sorting them. What is written here goes through the cash book, so a cost stands in one place.
import { useState } from 'react'
import { Archive, ChevronLeft, ChevronRight, Plus } from 'lucide-react'
import { Button, Field, Input, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, Drawer, SearchSelect } from '@siso-blocks/bos/desk'
import { useBox } from '../base/box.ts'
import { Nothing } from '../base/nothing.tsx'
import { to } from '../base/words.ts'
import { closedUntil } from './closed.ts'
import { sortCost, type Kept } from './costs.ts'
import { Big, CourseY, Pick } from './parts.tsx'
import { courseOf, dayOn } from './period.ts'
import { Opened, useLines } from './pl.tsx'
import { daySays, fill, monthShort, periodIn, useSum, useT } from './say.ts'
import { useMore } from './say-more.ts'
import { usePieces, useToday } from './use.ts'

export function Spend({ path }: { path: string[] }) {
  const t = useT(), m = useMore(), sum = useSum(), { pieces, costs, when, all } = useLines(), { one, before } = when
  if (path[0] === 'sort') return <Sort />
  if (path.length) return <Opened at="costs" id={`spend ${path.join(' ')}`} />
  const mine = pieces.filter((each) => each.part === 'spend'), { spend, now, was } = all, there = spend.filter((each) => each.cents), top = Math.min(-1, ...there.map((each) => each.cents)), share = (cents: number) => (now.spent ? Math.round((cents / now.spent) * 100) : 0)
  return <>
    <Pick when={when} />
    {!there.length ? <Nothing under scene="reading-room" title={t.noRows} line={when.running ? t.emptyWhy : undefined} /> : <>
      <Big name={m.spent} cents={-now.spent} was={-was.spent} when={when} spent>
        <CourseY key={one.id} points={courseOf(mine.map((each) => ({ day: each.day, cents: -each.cents })), one, before, when.today)} label={t.line} names={{ now: periodIn(one, one), before: periodIn(before, one) }} format={sum} sayAt={(day) => (one.is === 'year' ? monthShort(day) : daySays(day))} ticks={(day, n) => (one.is === 'year' ? (n % 2 ? undefined : monthShort(day)) : one.is === 'quarter' ? (day.endsWith('-01') ? monthShort(day) : undefined) : n % 7 ? undefined : daySays(day))} />
      </Big>
      {there.map((large) => <section key={large.id} className="ws-profit-list ws-profit-large" data-sales="" aria-label={costs.name(large.cost!)}>
        <h3><a href={to('profit', 'costs', large.cost!)}>{costs.name(large.cost!)}</a><span>{sum(-large.cents)}</span></h3>
        <ul>{large.has.filter((each) => each.cents).map((each) => <li key={each.id}><a href={to('profit', 'costs', ...each.id.split(' ').slice(1))}><span className="ws-profit-name"><b>{costs.name(each.cost!)}</b><small>{fill(m.ofAll, { n: share(each.cents) })}</small><i aria-hidden="true"><i style={{ inlineSize: `${Math.max(0, Math.min(100, (each.cents / top) * 100))}%` }} /></i></span><span>{sum(-each.cents)}</span></a></li>)}</ul>
      </section>)}
      <p className="ws-profit-note">{t.how}</p>
    </>}
  </>
}

/** Where each kind of cost stands, and moving one. */
function Sort() {
  const m = useMore(), t = useT(), { costs, pieces } = usePieces(), today = useToday(), [open, setOpen] = useState<string | null>(null), [shown, setShown] = useState<string>('new'), tree = costs.tree(today)
  const loose = [...new Set(pieces.flatMap((one) => (one.part === 'spend' && one.cost?.startsWith('~') && one.cost.length > 1 && costs.of(one.cost.slice(1), today).top === 'loose' ? [one.cost.slice(1)] : [])))].slice(0, 12), show = (id: string) => { setShown(id); setOpen(id) }
  const line = (one: { id: string; name: string; off?: true }) => <li key={one.id}><button type="button" onClick={() => show(one.id)}><b>{one.name}</b>{one.off ? <small>{m.away}</small> : <ChevronRight aria-hidden="true" />}</button></li>
  return <>
    <nav className="ws-profit-up" aria-label={t.costs}><a href={to('profit', 'costs')}><ChevronLeft aria-hidden="true" />{t.costs}</a></nav>
    <header className="ws-profit-one"><h2>{m.sort}</h2><Button onClick={() => show('new')}><Plus aria-hidden="true" />{m.add}</Button></header>
    <p className="ws-profit-note">{m.sortSays}</p>
    {loose.length ? <section className="ws-profit-sort"><h3>{m.loose}</h3><ul>{loose.map((name) => line({ id: `~${name}`, name }))}</ul></section> : null}
    {tree.map((top) => <section key={top.id} className="ws-profit-sort"><h3><button type="button" onClick={() => show(top.id)}>{top.name}</button>{top.off ? <small>{m.away}</small> : null}</h3><ul>{top.has.map((one) => line(one))}</ul></section>)}
    <Drawer open={!!open} onClose={() => setOpen(null)} title={shown === 'new' ? m.add : m.edit} closeLabel={m.close}><Put key={`${shown} ${open ? 1 : 0}`} id={shown} tree={tree} name={shown === 'new' ? '' : shown.startsWith('~') ? shown.slice(1) : costs.name(shown)} today={today} onClose={() => setOpen(null)} /></Drawer>
  </>
}
function Put({ id, name: was, tree, today, onClose }: { id: string; name: string; tree: Kept[]; today: string; onClose: () => void }) {
  const box = useBox(), m = useMore(), { toast } = useToast(), fresh = id === 'new' || id.startsWith('~'), large = tree.find((one) => one.id === id), up = large ? '' : tree.find((one) => one.has.some((each) => each.id === id))?.id, [name, setName] = useState(was), [under, setUnder] = useState<string | null>(up ?? (fresh ? null : '')), off = (large ?? tree.flatMap((one) => one.has).find((one) => one.id === id))?.off
  // From this month on; and never into a month that is closed.
  const shut = closedUntil(box), first = `${today.slice(0, 7)}-01`, from = fresh ? (shut ? dayOn(shut, 1) : '0000-01-01') : shut && first <= shut ? dayOn(shut, 1) : first
  const put = (away: boolean) => { const said = sortCost(box, { ...(fresh ? {} : { id }), name, ...(under ? { under } : {}), ...((under ? tree.find((one) => one.id === under)?.aside : large?.aside) ? { aside: true } : {}), ...(away ? { off: true } : {}), from }); if (typeof said === 'string') { toast({ type: 'error', title: m[`w_${said}`] }); return } toast({ type: 'success', title: m.saved }); onClose() }
  return <form className="ws-profit-form" onSubmit={(event) => { event.preventDefault(); if (name.trim() && under !== null) put(!!off) }}>
    <Field label={m.name}>{(props) => <Input {...props} value={name} onChange={(event) => setName(event.target.value)} />}</Field>
    {large?.has.length ? null : <SearchSelect label={m.under} placeholder={m.pick} emptyMessage={m.w_under} options={[...tree.filter((one) => one.id !== id && !one.off).map((one) => ({ value: one.id, label: one.name })), { value: '', label: m.large }]} value={under} onValueChange={setUnder} />}
    <ActionFoot stick><Button type="submit" disabled={!name.trim() || under === null}>{m.save}</Button>{fresh ? null : <Button variant="outline" onClick={() => put(!off)}><Archive aria-hidden="true" />{off ? m.on : m.off}</Button>}</ActionFoot>
  </form>
}
