// origin: siso build. Every customer: what they owe together, who needs somebody now, and then everybody, each with what they bought, what is open and when
// they were last here. A debt has its button on the row.
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, SearchInput, SegmentedControl, StateNotice, portraitGround, useFaces } from '@siso-blocks/bos/ui'
import { best, Drawer, FilterGroup, FilterMenu, type DeskColumn } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, type Box } from '../base/box.ts'
import { Dots, Two } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { Records, LookTable, PreviewFields, usePreviewAccess, type LookContent } from '../base/records.tsx'
import { ContactFace } from '../base/bust.tsx'
import { ThingPicture } from '../base/thing-picture.tsx'
import { go, to, words } from '../base/words.ts'
import { parseEnum, readHashQuery, writeHashQuery } from '../base/url-state.ts'
import { comingOf } from '../debts/owed.ts'
import { stepOf } from '../order-rules/quotes.ts'
import { isOwner, manages } from '../base/line.ts'
import { TEAM, teamOf, teamsOf } from '../base/teams.ts'
import { since } from '../calls/say.ts'
import { exact, fill, numbered } from '../till/said.ts'
import { useAsks } from './asks.tsx'
import { Collect } from './collect.tsx'
import { Owes, useSeesOwed, useSeesTakings } from './owes.tsx'
import { factsOf, oldWords, owesWords } from '../order-rules/index.ts'
import { beside, sums } from './parts.tsx'
import { useT } from './said.ts'
import { LastThing, shownOf, useBought } from './last-thing.tsx'
import { keepersOf } from './who.ts'
import { stageName, STAGES } from './stage.ts'
import { useAccountWords, useIndex } from './accounts.tsx'
import { needToday, Needs } from './today.tsx'
import { useSavedFilters } from '../yours/table-prefs.ts'
import type { Customer } from './use.ts'

const DAY = 86_400_000
const BOUGHT = { d30: ({ known }: Customer, now: number) => !!known.last && now - known.last < 30 * DAY, d90: ({ known }: Customer, now: number) => !!known.last && now - known.last > 90 * DAY, never: ({ known }: Customer) => !known.times } as const
export const match = (q: string, list: Customer[]) => (q.trim() ? best(q.trim(), list, (one) => ({ label: one.name, codes: [one.phone.replace(/\D/g, ''), one.phone, one.email].filter(Boolean) })) : list)

/** Whoever looks after them, and the team they are in as `@` and its id. */
const keeps = (box: Box, one: Customer): string[] => { const all = keepersOf(one); return [...new Set(all.flatMap((id) => { const team = teamOf(box, id); return team ? [TEAM + team.id, id] : [id] }))] }
export function All({ list, sell, today, whose = '' }: { list: Customer[]; sell: boolean; today: string; /** Somebody, or `@` and a team: only theirs. */ whose?: string }) {
  const t = useT(), { currency, lang } = useHouse(), saved = useSavedFilters('customers', { allowed: ['owing', 'kind', 'bought', 'stage', 'who'] })
  const sf = (k: string, fallback = '') => (typeof saved.filters[k] === 'string' ? saved.filters[k] : fallback)
  const urlInit = useMemo(() => readHashQuery(), [])
  const [q, setQ] = useState(() => urlInit.get('q') ?? '')
  const sees = useSeesOwed(), [wantsOwing, setOwing] = useState(() => parseEnum(urlInit.get('owing'), ['all', 'owing'] as const, sf('owing', 'all') as 'all' | 'owing')), owing = sees ? wantsOwing : 'all'
  const [kind, setKind] = useState(() => urlInit.get('kind') ?? sf('kind'))
  const [bought, setBought] = useState(() => parseEnum(urlInit.get('bought'), ['', 'd30', 'd90', 'never'] as const, sf('bought') as '' | 'd30' | 'd90' | 'never'))
  const [stage, setStage] = useState(() => urlInit.get('stage') ?? sf('stage'))
  const [who, setWho] = useState(() => whose || urlInit.get('who') || sf('who'))
  const box = useBox(), people = useAll('person'), [now] = useState(() => Date.now())
  const mounted = useRef(false)
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return }
    saved.setFilters({ owing: owing === 'all' ? '' : owing, kind, bought, stage, who: whose ? '' : who })
    writeHashQuery({ q, owing: owing === 'all' ? '' : owing, kind, bought, stage, who: whose ? '' : who })
  }, [q, owing, kind, bought, stage, who, whose])
  const kinds = new Map<string, number>(); for (const one of list) if (one.kind) kinds.set(one.kind, (kinds.get(one.kind) ?? 0) + 1)
  const kept = useMemo(() => new Map(list.map((one) => [one.id, keeps(box, one)])), [list, box, people]), hands = new Map<string, number>(); for (const all of kept.values()) for (const id of all) hands.set(id, (hands.get(id) ?? 0) + 1)
  const handName = (id: string) => (id.startsWith(TEAM) ? teamsOf(box).find((one) => one.id === id.slice(1))?.name : people.find((one) => one.id === id)?.name) ?? '', last = useMemo(() => [...list].sort((a, z) => Number(a.stage === 'no') - Number(z.stage === 'no') || (z.seen ?? 0) - (a.seen ?? 0) || a.name.localeCompare(z.name)), [list])
  const [level, setLevel] = useState(''), plan = useAll('tierPlan')[0], members = useAll('memberTier')
  const levels = useMemo(() => new Map(members.map(member => [member.id, member.level])), [members])
  const index = useIndex(), a = useAccountWords(), ids = q.trim() ? index.lookup(q) : []
  const rows = (ids.length ? last.filter(one => ids.includes(one.id)) : match(q, last)).filter((one) => (!plan || !level || levels.get(one.id) === level) && (owing === 'all' || one.known.due.size > 0) && (!kind || one.kind === kind) && (!who || kept.get(one.id)!.includes(who)) && (!stage || one.stage === stage) && (!bought || BOUGHT[bought as keyof typeof BOUGHT](one, now))), clear = () => { setKind(''); setBought(''); setStage(''); setWho('') }
  const finding = !!q.trim(), narrowed = owing === 'owing' || !!(kind || bought || stage || who || level), owes = list.filter((one) => one.known.due.size).length, lately = list.filter((one) => BOUGHT.d30(one, now)).length, sum = (n: number) => exact(n, currency), boss = isOwner(box.one('person', box.me)) || manages(box, box.me)
  const takings = useSeesTakings()
  const spent = list.reduce((all, { known }) => all + (known.spent.get(currency) ?? 0), 0), deals = list.reduce((all, { known }) => all + known.times, 0)
  const rowsAll = useAll('row'), keys = useAll('contactKey'), threads = useAll('thread'), turns = useAll('turn'), bills = useAll('bill'), calls = useAll('call'), orders = useAll('order'), payments = useAll('payment'), visits = useAll('visit'), old = useAll('openingDebt'), ways = useAll('transit')
  const debt = useMemo(() => comingOf(box, currency, today), [box, rowsAll, bills, orders, payments, old, ways, currency, today]), owedTotal = debt.total - debt.sent
  const dueCount = useMemo(() => needToday(box, now, boss, lang).length, [box, rowsAll, keys, threads, turns, bills, calls, orders, visits, now, boss, lang]), waitingAsks = useAsks().filter((one) => ['new', 'talk', 'sent'].includes(stepOf(one))).length
  if (!list.length) return <Nothing card="fox-calling-cards" under scene="welcome" picture="customers" title={t.none} line={t.noneWhy} />
  return (
    <div className="ws-cust-part">
      {/* Somebody rings: the field is the first thing under the tabs, and while it is typed in only who was found stands under it. Return opens the only one. */}
      <div className="dk-tools ws-cust-find" role="search" onKeyDown={(event) => { if (event.key === 'Enter' && finding && rows.length === 1) go('customers', rows[0]!.id) }}><SearchInput value={q} onValueChange={setQ} label={a.find} placeholder={a.find} /></div>
      <section className="ws-cust-stats" aria-label={t.title} hidden={finding}>
        <div className="ws-cust-stat"><span className="ws-cust-stat-label">{t.title}</span><strong className="ws-cust-stat-value">{numbered(list.length)}</strong><span className="ws-cust-stat-sub">{fill(t.boughtLately, { n: numbered(lately) })}</span></div>
        {takings ? <div className="ws-cust-stat"><span className="ws-cust-stat-label">{t.boughtAll}</span><strong className="ws-cust-stat-value">{sum(spent)}</strong><span className="ws-cust-stat-sub">{deals === 1 ? t.deal_ : fill(t.deals_, { n: numbered(deals) })}</span></div> : null}
        <button type="button" className="ws-cust-stat" onClick={() => setOwing(owing === 'owing' ? 'all' : 'owing')}><span className="ws-cust-stat-label">{t.owed}</span><strong className="ws-cust-stat-value">{sees ? sum(owedTotal) : '–'}</strong><span className="ws-cust-stat-sub" data-late={(sees && debt.late > 0) || undefined}>{!sees ? owesWords('unknown', lang) : debt.late > 0 ? <><i className="ws-cust-stat-dot" aria-hidden="true" />{sum(debt.late)} {t.lateSum}{debt.sent > 0 ? ` · ${fill(t.transitNote, { sum: sum(debt.sent) })}` : ''}</> : owes ? `${numbered(owes)} ${t.owing.toLowerCase()}${debt.sent > 0 ? ` · ${fill(t.transitNote, { sum: sum(debt.sent) })}` : ''}` : debt.sent > 0 ? fill(t.transitNote, { sum: sum(debt.sent) }) : t.nothingLate}</span></button>
        <button type="button" className="ws-cust-stat" onClick={() => (waitingAsks && !dueCount ? go('customers', 'asks') : document.getElementById('ws-cust-needs')?.scrollIntoView({ behavior: 'smooth' }))}><span className="ws-cust-stat-label">{t.needYou}</span><strong className="ws-cust-stat-value">{numbered(dueCount)}</strong><span className="ws-cust-stat-sub">{waitingAsks ? fill(t.askingN, { n: numbered(waitingAsks) }) : dueCount ? t.cards : t.allClear}</span></button>
      </section>
      <Needs list={list} hidden={finding} />
      <section aria-labelledby="ws-cust-all" className="ws-cust-everybody">
        <h2 id="ws-cust-all" aria-live="polite">{finding ? <>{t.found}<small>{numbered(rows.length)}</small></> : t.everyone}</h2>
        {plan ? <div className="dk-tools" hidden={finding && !narrowed}>{plan.levels.map(item => <Button size="sm" key={item.id} variant={level === item.id ? undefined : 'outline'} aria-pressed={level === item.id} onClick={() => setLevel(level === item.id ? '' : item.id)}>{item.name} · {list.filter(one => levels.get(one.id) === item.id).length}</Button>)}</div> : null}
        {/* While somebody is looked for these step aside too, unless one of them is on and hides somebody. */}
        <div className="dk-tools" role="group" aria-label={t.owed} hidden={finding && !narrowed}>
          <SegmentedControl label={t.owed} value={owing} onValueChange={(value) => setOwing(value as typeof owing)} options={[{ value: 'all', label: `${t.everybody} ${numbered(list.length)}` }, ...(sees ? [{ value: 'owing', label: `${t.owing} ${numbered(owes)}` }] : [])]} />
          <FilterMenu count={Number(!!kind) + Number(!!bought) + Number(!!stage) + Number(!!who)} onClear={clear}>
            <FilterGroup name={t.stage} value={stage} onValueChange={setStage} options={STAGES.flatMap((value) => { const count = list.filter((one) => one.stage === value).length; return count ? [{ value, label: stageName(value, lang), count }] : [] })} />
            {hands.size ? <FilterGroup name={t.keeps} value={who} onValueChange={setWho} options={[...hands].filter(([id]) => handName(id)).sort((a, z) => Number(z[0].startsWith(TEAM)) - Number(a[0].startsWith(TEAM)) || z[1] - a[1]).map(([value, count]) => ({ value, label: handName(value), count }))} /> : null}
            {kinds.size ? <FilterGroup name={t.group} value={kind} onValueChange={setKind} options={[...kinds].sort((a, z) => z[1] - a[1]).map(([value, count]) => ({ value, label: value, count }))} /> : null}
            <FilterGroup name={t.lastBuy} value={bought} onValueChange={(value) => setBought(value as typeof bought)} options={(['d30', 'd90', 'never'] as const).map((value) => ({ value, label: t[value] }))} />
          </FilterMenu>
        </div>
        {!rows.length ? <StateNotice kind="no-results" title={owing === 'owing' && !q ? t.noOwing : t.noMatch} action={finding && narrowed ? <Button variant="outline" size="sm" onClick={() => { clear(); setLevel(''); setOwing('all') }}>{t.lookAll}</Button> : undefined} /> : <Rows rows={rows} sell={sell} now={now} q={q} />}
      </section>
    </div>
  )
}
const useCardWords = words({ last: 'Last bought', none: 'No purchases yet' }, { last: 'Mua gần đây', none: 'Chưa mua hàng' })
/** One side of what somebody stands at, so that a sum is written once on a card. */
const sideOf = (stands: Customer['known']['stands'], side: 'now' | 'ahead') => new Map([...stands].map(([currency, one]) => [currency, side === 'now' ? { ...one, ahead: 0 } : { ...one, now: 0, old: 0, late: 0 }]))
function Rows({ rows, sell, now, q }: { rows: Customer[]; sell: boolean; now: number; q: string }) {
  const t = useT(), { currency, lang } = useHouse(), [taking, setTaking] = useState<Customer>(), [open, setOpen] = useState(false), none = <span className="ws-cust-soft">–</span>
  const card = useCardWords(), sees = useSeesOwed(), things = useBought(), faces = useFaces()
  const allowed = usePreviewAccess()
  const look: LookContent<Customer> = {
    allowed: one => allowed(one.row),
    title: one => one.name, href: one => to('customers', one.id),
    detail: one => <>
      <div className="ws-look-person"><ContactFace name={one.name} size={48} />
        <div><strong>{stageName(one.stage, lang)}</strong>
          {sees && one.known.spent.size ? <div>{t.boughtAll} · {sums(one.known.spent)}</div> : null}
          <Owes stands={one.known.stands} at="start" quiet />
        </div>
      </div>
      <PreviewFields table={one.table} row={one.row} editable={field => field.type !== 'phone'} />
    </>,
  }
  /** Looked for by number or address: that is what the row says, so that the one who rings is known by it. */
  const contact = q.includes('@') ? 'email' : /\d{3}/.test(q.replace(/\D/g, '')) ? 'phone' : undefined
  /** In one line of a phone: owed now, and what of it is from before this book. */
  function dueSays(stands: Customer['known']['stands']) {
    const facts = factsOf(sideOf(stands, 'now')), old = facts.filter((one) => one.old)
    if (!old.length) return t.owed
    return old.length === facts.length && old.every((one) => one.old === one.cents) ? owesWords('oldAll', lang) : [t.owed, ...old.map((one) => oldWords(exact(one.old, one.currency), lang))].join(', ')
  }
  const close = () => setOpen(false)
  const take = (one: Customer) => { setTaking(one); setOpen(true) }
  function balance({ known }: Customer) {
    const due = known.stands.get(currency) ?? known.stands.values().next().value
    return due?.now ? 1e12 + due.now : due?.ahead ?? 0
  }
  const columns: DeskColumn<Customer>[] = [
    { id: 'name', header: t.name, value: (one) => one.name, cell: (one) => <Two who={one.name} top={one.name} under={one.phone || beside(one) ? <Dots of={[one.phone, beside(one)]} /> : undefined} /> },
    { id: 'stage', header: t.stage, priority: 3, value: (one) => STAGES.indexOf(one.stage), cell: (one) => stageName(one.stage, lang) },
    { id: 'seen', priority: 2, header: t.seen, value: row => row.seen ?? 0,
      cell: ({ seen }) => seen ? fill(t.ago, { n: since(seen, now, lang) }) : none },
    { id: 'bought', priority: 2, header: t.boughtAll, numeric: true, value: row => row.known.spent.get(currency) ?? 0,
      cell: ({ known }) => known.spent.size ? sums(known.spent) : none },
    { id: 'owed', phone: 'end', header: t.balance, numeric: true, value: balance, cell: row => <Owes stands={row.known.stands} /> },
  ]
  if (sell) columns.push({
    id: 'do', sortable: false, header: <span className="sr-only">{t.acts}</span>,
    cell: row => row.known.due.size > 0 && <span className="ws-cust-end"><Button size="sm" onClick={() => take(row)} variant="outline">{t.collect}</Button></span>,
  })
  const title = taking ? fill(t.collectFrom, { name: taking.name }) : ''
  return <>
    <Records rows={rows} label={t.title} look={look} table={<LookTable<Customer> look={look} label={t.title} columns={columns} rows={rows} rowKey={(one) => one.id} columnFilters={false} state="ready" />} content={(one, size) => {
      const { known, name } = one, recent = known.deals[0], last = things(one), items = last.map(line => line.name)
      const due = sees && known.due.size > 0, seen = one.seen ? fill(t.ago, { n: since(one.seen, now, lang) }) : ''
      const purchases = size === 'open' ? things(one, 3).slice(0, 3) : []
      const visit = () => go('customers', one.id), bought = shownOf(last)
      return {
        name, accent: portraitGround(name, faces), picture: <><ContactFace name={name} size={size === 'row' ? 40 : size === 'card' ? 100 : 160} />{size === 'card' && bought?.src ? <ThingPicture first={false} src={bought.src} name={bought.name} /> : null}</>,
        // In a row what they bought last stands as it looks; a card says it under the name.
        state: size === 'row' ? <LastThing thing={bought} none={stageName(one.stage, lang)} under={known.last ? fill(t.ago, { n: since(known.last, now, lang) }) : seen} /> : one.stage === 'again' ? null : <span>{stageName(one.stage, lang)}</span>, who: size !== 'row' && seen ? <span>{seen}</span> : null,
        sum: due ? <Owes stands={sideOf(known.stands, 'now')} at="end" /> : <span className="ws-cust-amount">{sees ? sums(known.spent) || none : none}<small>{t.boughtAll}</small></span>,
        compactLine: [contact && one[contact], due ? dueSays(known.stands) : one.stage === 'again' ? '' : stageName(one.stage, lang), items[0]?.split(',')[0] || (recent ? '' : card.none), seen].filter(Boolean).join(' · '),
        line: contact && one[contact] ? one[contact] : size === 'open' ? one.phone || one.email : size === 'row' ? [one.kind, beside(one)].filter(Boolean).join(' · ') : items.length ? card.last + ' · ' + items[0] : recent ? beside(one) : card.none,
        facts: <>{purchases.length ? <div className="ws-cust-recent"><b>{card.last}</b>
          {purchases.map((item, i) => <span key={i}><ThingPicture first={false} src={item.src || undefined} name={item.name} />{item.name}</span>)}
        </div> : null}
        {due ? <span>{t.boughtAll} · {sums(known.spent)}</span> : null}
        <Owes stands={due ? sideOf(known.stands, 'ahead') : known.stands} at="end" quiet /></>,
        act: sell && due ? { label: t.collect, run: () => take(one) } : undefined,
        onVisit: visit,
      }
    }} />
    <Drawer title={title} closeLabel={t.close} open={open} onClose={close}>
      {taking && open && <Collect name={taking.name} row={taking.id} key={taking.id} onClose={close} />}
    </Drawer>
  </>
}
