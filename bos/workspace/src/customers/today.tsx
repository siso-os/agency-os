// origin: siso build. Who needs somebody now: whoever waits for an answer, then whom to call, each with the reason in one line and the one thing to do. The
// order is the job, so it is not sorted. A short row of them stands on the page, the rest one tap away.
import { useMemo, useState, type ReactNode } from 'react'
import { Button } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { FilterGroup, FilterMenu } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, usePeople, type Box } from '../base/box.ts'
import { go, words } from '../base/words.ts'
import { reason } from '../calls/say.ts'
import { weighed } from '../calls/weighed.tsx'
import { everyDue, todayFor, type Due } from '../calls/who.ts'
import { isOwner, manages } from '../base/line.ts'
import { hasTeam, mineOf } from '../base/teams.ts'
import { dayAt, dayKey } from '../fields/values.ts'
import { fill, numbered } from '../till/said.ts'
import { owed } from '../inbox/owe.ts'
import { shownOf, useBought } from './last-thing.tsx'
import { WhoNeeds } from './need-row.tsx'
import { useT, wireWords } from './said.ts'
import type { Customer } from './use.ts'

export interface Need extends Due { /** How far the time we promised is used up. */ share?: number; inboxes?: string[]; sellers?: string[] }
const FEW = 5, TEAM = '*', answers = (one: Due) => one.why === 'waits'
const useJobs = words({ write: 'Write back', ring: 'To call' }, { write: 'Cần trả lời', ring: 'Cần gọi' })
/** One job of the two: a short row of them, the rest one tap away. */
function Job({ name, all, tool, row }: { name: string; all: Need[]; tool?: ReactNode; row: (one: Need) => ReactNode }) {
  const t = useT(), [whole, setWhole] = useState(false)
  return <div>
    <header><h3>{name}<small>{numbered(all.length)}</small></h3>{tool}</header>
    <ul className="ws-cust-rows">{(whole ? all : all.slice(0, FEW)).map(row)}</ul>
    {all.length > FEW ? <button type="button" className="ws-cust-all" aria-expanded={whole} onClick={() => setWhole(!whole)}>{whole ? t.fewer : fill(t.seeAll, { n: numbered(all.length) })}</button> : null}
  </div>
}
export function needToday(box: Box, now: number, boss: boolean, lang: 'en' | 'vi') {
    const visible = box.all('thread').filter(thread => boss || !thread.whose || thread.whose === box.me)
    const waits = owed(box, now, visible).flatMap(({ thread, threads, since, share }) => {
      if (!thread || !since) return []
      const all = threads ?? [thread], labels = all.map(item => box.one('desk', item.desk)?.name ?? wireWords(item.wire, lang))
      return [{ id: thread.id, thread, name: thread.who.name, at: since, why: 'waits' as const, missed: 0, weight: 0, also: [], whose: thread.whose, share,
        inboxes: labels, sellers: [...new Set(all.flatMap(item => item.whose ?? []))], covered: [thread.id, ...(thread.row ? [thread.row] : []), ...all.flatMap(item => [item.id, ...(item.row ? [item.row] : [])])] }]
    })
    const waiting = new Set(waits.flatMap(wait => wait.covered))
    const ring = everyDue(box, now).filter(one => !answers(one) && !waiting.has(one.id) && (boss || !one.whose || one.whose === box.me))
    return [...waits, ...ring] as Need[]
}
export function Needs({ list, hidden }: { list: Customer[]; /** Somebody is being looked for: this waits, as it stands. */ hidden?: boolean }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), people = usePeople(), now = useNow(60_000), [whose, setWhose] = useState(''), j = useJobs(), bought = useBought(), known = useMemo(() => new Map(list.map((one) => [one.id, one])), [list])
  const rows = useAll('row'), keys = useAll('contactKey'), threads = useAll('thread'), turns = useAll('turn'), bills = useAll('bill'), calls = useAll('call'), orders = useAll('order'), visits = useAll('visit'), boss = isOwner(box.one('person', box.me)) || manages(box, box.me)
  const desks = useAll('desk')
  const due = useMemo(() => needToday(box, now, boss, lang), [box, rows, keys, threads, turns, bills, calls, orders, visits, desks, now, boss, lang])
  const team = mineOf(box, box.me), near = hasTeam(box, box.me)
  const assigned = (one: typeof due[number]) => one.sellers ?? (one.whose ? [one.whose] : [])
  const mine = due.filter(one => !whose || (whose === '-' ? !assigned(one).length : assigned(one).some(id => whose === TEAM ? team.has(id) : id === whose)))
  const sellers = [...new Set(due.flatMap(assigned))]
  const start = dayAt(dayKey(now)), rung = todayFor(box, box.me, boss, now).done.filter((one) => one.how === 'spoke').length, fresh = list.filter((one) => one.row.made >= start).length
  const did = [rung ? (rung === 1 ? t.call : fill(t.calls, { n: numbered(rung) })) : '', fresh ? (fresh === 1 ? t.newOne : fill(t.news, { n: numbered(fresh) })) : ''].filter(Boolean).join(' · ')
  const row = (one: Need) => { const says = reason(one, lang, now), money = one.why === 'late' || one.why === 'word'
    return <WhoNeeds key={`${one.why === 'waits' ? 'wait' : 'due'}:${one.id}`} one={one} now={now} why={weighed(says)} says={says.replaceAll('*', '')} keeper={boss ? assigned(one).map((id) => people.get(id)?.name).join(', ') : ''} thing={answers(one) || money ? undefined : shownOf(bought(known.get(one.id)))} /> }
  const write = mine.filter(answers), ring = mine.filter((one) => !answers(one))
  return (
    <section aria-labelledby="ws-cust-needs" hidden={hidden}>
      <header className="ws-cust-over"><h2 id="ws-cust-needs">{t.needYou}{due.length ? <small>{numbered(due.length)}</small> : null}</h2><span className="ws-cust-tools">{boss && sellers.length > 1 ? <FilterMenu count={Number(!!whose)} onClear={() => setWhose('')} label={whose === TEAM ? t.myTeam : whose ? people.get(whose)?.name ?? t.nobody : t.owner}><FilterGroup name={t.owner} value={whose} onValueChange={setWhose} options={[...(near ? [{ value: TEAM, label: t.myTeam }] : []), { value: '-', label: t.nobody }, ...sellers.map((value) => ({ value, label: people.get(value)?.name ?? value }))]} /></FilterMenu> : null}</span></header>
      {mine.length ? <div className="ws-cust-need-jobs">
        {write.length ? <Job name={j.write} all={write} row={row} /> : null}
        {ring.length ? <Job name={j.ring} all={ring} row={row} tool={<Button variant="outline" size="sm" onClick={() => go('calls')}>{t.cards}</Button>} /> : null}
      </div> : <p className="ws-cust-soft">{t.dayNone}</p>}
      {did ? <p className="ws-cust-soft ws-cust-did">{fill(t.did, { what: did })}</p> : null}
    </section>
  )
}
